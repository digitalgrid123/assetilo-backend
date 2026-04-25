import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { Asset } from '../../asset/entities/asset.entity';
import { Site } from '../../organization/entities/site.entity';
import { Organization } from '../../organization/entities/organization.entity';
import {
  AgentAlert,
  AgentType,
  AlertSeverity,
  AlertStatus,
  AlertScope,
} from '../entities/agent-alert.entity';
import { CacheService } from '../../cache/cache.service';
import { AGENT_CACHE_KEYS } from '../../shared/constants/cache-keys.constant';
import { PromptBuilder } from '../../chat/utils/prompt-builder.util';
import { AgentAnalysisResult } from '../types/agent.types';
import { OpenAIService } from '../../shared/services/openai.service';

interface MaintenanceMetrics {
  totalAssets: number;
  assetsNeedingMaintenance: number;
  overdueMaintenanceCount: number;
  criticalRiskAssets: number;
  avgAssetAge: number;
  maintenanceRate: number;
}

interface MaintenanceAnalysisData {
  type: string;
  count?: number;
  rate?: number;
  total?: number;
  overdueCount?: number;
  criticalCount?: number;
  affected?: string[];
  assetName?: string;
  assetTagId?: string;
  assetAge?: number;
  maintenanceStatus?: string;
}

@Injectable()
export class MaintenanceAgentService {
  private readonly logger = new Logger(MaintenanceAgentService.name);
  private readonly enabled: boolean;
  private aiCallCount = 0;
  private readonly MAX_AI_CALLS_PER_RUN: number;
  private readonly USE_AI_FOR_ALERTS: boolean;
  private readonly AI_CACHE_TTL = 7200;

  constructor(
    @InjectRepository(Asset) private assetRepository: Repository<Asset>,
    @InjectRepository(Site) private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(AgentAlert)
    private alertRepository: Repository<AgentAlert>,
    private cacheService: CacheService,
    private configService: ConfigService,
    private openaiService: OpenAIService,
  ) {
    this.enabled = this.configService.get<boolean>(
      'AGENT_MAINTENANCE_CHECK_ENABLED',
      true,
    );
    this.MAX_AI_CALLS_PER_RUN = this.configService.get<number>(
      'AGENT_MAX_AI_CALLS_PER_RUN',
      10,
    );
    this.USE_AI_FOR_ALERTS = this.configService.get<boolean>(
      'AGENT_USE_AI_ANALYSIS',
      false,
    );
    this.logger.log(
      `Maintenance Agent initialized - Enabled: ${this.enabled}, AI: ${this.USE_AI_FOR_ALERTS ? 'ON' : 'OFF'}, Max calls: ${this.MAX_AI_CALLS_PER_RUN}`,
    );
  }

  @Cron('0 0 * * *')
  async runScheduledCheck(): Promise<void> {
    if (!this.enabled) return;

    this.aiCallCount = 0;

    try {
      const sites = await this.siteRepository.find({
        select: { id: true },
        take: 100,
      });
      const results = await Promise.allSettled(
        sites.map((s) => this.analyzeSiteMaintenance(s.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Maintenance check complete: ${sites.length} sites, ${failed} failed`,
      );
      await this.cacheService.set(
        AGENT_CACHE_KEYS.LAST_RUN('maintenance', 0),
        new Date().toISOString(),
        86400,
      );
    } catch (error) {
      this.logger.error('Maintenance scheduled check failed', error);
    }
  }

  async analyzeSiteMaintenance(siteId: number): Promise<AgentAlert[]> {
    const createdAlerts: AgentAlert[] = [];
    try {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['assets'],
      });

      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId },
      });

      const metrics = this.calculateMaintenanceMetrics(assets);

      const alerts: Array<{
        type: string;
        severity: AlertSeverity;
        data: MaintenanceAnalysisData;
      }> = [];

      // High maintenance need alert
      if (metrics.maintenanceRate > 0.3) {
        alerts.push({
          type: 'high_maintenance_need',
          severity: AlertSeverity.HIGH,
          data: {
            type: 'high_maintenance_need',
            count: metrics.assetsNeedingMaintenance,
            rate: metrics.maintenanceRate,
            total: metrics.totalAssets,
          },
        });
      }

      // Overdue maintenance alert
      if (metrics.overdueMaintenanceCount > metrics.totalAssets * 0.1) {
        alerts.push({
          type: 'overdue_maintenance',
          severity: AlertSeverity.CRITICAL,
          data: {
            type: 'overdue_maintenance',
            count: metrics.overdueMaintenanceCount,
            total: metrics.totalAssets,
          },
        });
      }

      // Critical risk alert
      if (metrics.criticalRiskAssets > 0) {
        alerts.push({
          type: 'asset_critical_maintenance',
          severity: AlertSeverity.CRITICAL,
          data: {
            type: 'asset_critical_maintenance',
            count: metrics.criticalRiskAssets,
            total: metrics.totalAssets,
          },
        });
      }

      // Process each alert
      for (const alert of alerts) {
        const analysis = await this.analyzeWithAI(
          site.name,
          alert.data,
          alert.severity,
        );
        const dedupeKey = this.buildDedupeKey(alert.type, siteId, {
          rate: alert.data.rate || 0,
        });

        const createdAlert = await this.tryCreateAlertWithLock(dedupeKey, () =>
          this.createAlert(siteId, null, null, analysis, AlertScope.SITE),
        );
        if (createdAlert) {
          createdAlerts.push(createdAlert);
        }
      }
    } catch (error) {
      this.logger.error(
        `analyzeSiteMaintenance failed for site ${siteId}`,
        error,
      );
    }
    return createdAlerts;
  }

  async analyzeOrganizationMaintenance(
    organizationId: number,
  ): Promise<AgentAlert[]> {
    const createdAlerts: AgentAlert[] = [];
    try {
      const sites = await this.siteRepository.find({
        where: { organizationId },
        select: { id: true },
      });

      const siteMaintenanceMap = new Map<
        number,
        { site: Site; metrics: MaintenanceMetrics }
      >();

      for (const site of sites) {
        const assets = await this.assetRepository.find({
          where: { siteId: site.id },
        });
        const metrics = this.calculateMaintenanceMetrics(assets);
        const siteData = await this.siteRepository.findOne({
          where: { id: site.id },
        });
        if (siteData) {
          siteMaintenanceMap.set(site.id, { site: siteData, metrics });
        }
      }
    } catch (error) {
      this.logger.error(
        `analyzeOrganizationMaintenance failed for org ${organizationId}`,
        error,
      );
    }
    return createdAlerts;
  }

  private calculateMaintenanceMetrics(assets: Asset[]): MaintenanceMetrics {
    const total = assets.length;

    let assetsNeedingMaintenance = 0;
    let overdueMaintenanceCount = 0;
    let criticalRiskCount = 0;
    let totalAge = 0;

    for (const asset of assets) {
      const ageYears = this.getAssetAgeInYears(asset);
      totalAge += ageYears;

      // Assets over 5 years old need maintenance
      if (ageYears > 5) {
        assetsNeedingMaintenance++;
      }

      // Assets over 7 years without update are overdue
      if (this.getDaysSinceUpdate(asset) > 365 * 7) {
        overdueMaintenanceCount++;
      }

      // Assets over 10 years are critical risk
      if (ageYears > 10) {
        criticalRiskCount++;
      }
    }

    return {
      totalAssets: total,
      assetsNeedingMaintenance,
      overdueMaintenanceCount,
      criticalRiskAssets: criticalRiskCount,
      avgAssetAge: total > 0 ? totalAge / total : 0,
      maintenanceRate: total > 0 ? assetsNeedingMaintenance / total : 0,
    };
  }

  private getAssetAgeInYears(asset: Asset): number {
    const purchaseDate = asset.purchaseDate || asset.createdAt || new Date();
    const ageMs = Date.now() - purchaseDate.getTime();
    return ageMs / (1000 * 60 * 60 * 24 * 365.25);
  }

  private getDaysSinceUpdate(asset: Asset): number {
    const lastUpdate = asset.updatedAt || asset.createdAt || new Date();
    const diffMs = Date.now() - lastUpdate.getTime();
    return diffMs / (1000 * 60 * 60 * 24);
  }

  private async analyzeWithAI(
    contextName: string,
    analysisData: MaintenanceAnalysisData,
    severity: AlertSeverity,
  ): Promise<AgentAnalysisResult> {
    if (
      !this.USE_AI_FOR_ALERTS ||
      this.aiCallCount >= this.MAX_AI_CALLS_PER_RUN
    ) {
      return {
        severity,
        message: this.getDefaultRecommendation(analysisData.type),
        aiAnalysis: '',
        actionRequired: '',
        metadata: {
          tasks: this.generateMaintenanceTasks(analysisData),
        },
      };
    }

    this.aiCallCount++;

    try {
      const prompt = PromptBuilder.buildAgentPrompt({
        agentType: 'Maintenance Risk Agent',
        siteName: contextName,
        metrics: analysisData as unknown as Record<string, string | number>,
        threshold: { maxAge: 5, criticalAge: 10 },
      });

      const openai = this.openaiService.getClient();
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        max_tokens: 500,
        temperature: 0.3,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content:
              'Analyze maintenance risks: 1) issue 2) action 3) impact. Max 3 sentences each.',
          },
        ],
      });

      if (!completion.choices?.[0]?.message?.content) {
        return {
          severity,
          message: this.getDefaultRecommendation(analysisData.type),
          aiAnalysis: '',
          actionRequired: '',
          metadata: {},
        };
      }

      if (completion.usage?.total_tokens) {
        this.openaiService.trackTokenUsage(completion.usage.total_tokens);
      }

      const aiResponse = completion.choices[0].message.content;

      return {
        severity,
        message: this.getDefaultRecommendation(analysisData.type),
        aiAnalysis: aiResponse,
        actionRequired: this.extractAction(aiResponse),
        metadata: {
          metricValue: analysisData.count ?? analysisData.rate ?? 0,
          tasks: this.generateMaintenanceTasks(analysisData),
        },
      };
    } catch (error) {
      this.logger.warn(
        `AI analysis failed: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return {
        severity,
        message: this.getDefaultRecommendation(analysisData.type),
        aiAnalysis: '',
        actionRequired: '',
        metadata: {},
      };
    }
  }

  private getDefaultRecommendation(type: string): string {
    const recommendations: Record<string, string> = {
      high_maintenance_need:
        'Schedule preventive maintenance for assets approaching end of service life. Review maintenance schedules.',
      overdue_maintenance:
        'Prioritize maintenance-overdue assets to prevent failures. Allocate resources immediately.',
      asset_critical_maintenance:
        'This asset is critical and requires immediate maintenance attention to prevent failure.',
      org_maintenance_alert:
        'Organization-wide maintenance backlog detected. Review and prioritize maintenance schedules across sites.',
    };

    return (
      recommendations[type] || 'Review and schedule maintenance as needed.'
    );
  }

  private extractAction(text: string): string {
    const lines = text.split('\n');
    for (const line of lines) {
      if (
        line.toLowerCase().includes('action') ||
        line.toLowerCase().includes('recommend')
      ) {
        return line.trim().substring(0, 150);
      }
    }
    return text.substring(0, 150);
  }

  private generateMaintenanceTasks(
    data: MaintenanceAnalysisData,
  ): Array<{
    id: string;
    title: string;
    info: string;
    assignee?: string;
    status: 'pending' | 'approved' | 'ignored';
    actionLabel?: string;
  }> {
    const tasks: Array<{
      id: string;
      title: string;
      info: string;
      assignee?: string;
      status: 'pending' | 'approved' | 'ignored';
      actionLabel?: string;
    }> = [];

    if (data.type === 'overdue_maintenance') {
      tasks.push({
        id: `maint-task-${Date.now()}-1`,
        title: 'Immediate maintenance review',
        info: `${data.count ?? 0} overdue assets`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'high_maintenance_need') {
      tasks.push({
        id: `maint-task-${Date.now()}-2`,
        title: 'Schedule preventive maintenance',
        info: `${Math.round((data.rate ?? 0) * 100)}% maintenance rate`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'asset_critical_maintenance') {
      tasks.push({
        id: `maint-task-${Date.now()}-3`,
        title: `Repair ${data.assetName || 'asset'}`,
        info: `Critical risk — Age: ${data.assetAge ?? 'unknown'} years`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    if (tasks.length === 0) {
      tasks.push({
        id: `maint-task-${Date.now()}-general`,
        title: 'General maintenance review',
        info: 'Awaiting review',
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    return tasks;
  }

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    const today = new Date().toISOString().slice(0, 10);
    const raw = JSON.stringify({ alertType, scopeId, today, ...extras });
    return `dedupe:maintenance:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async tryCreateAlertWithLock(
    dedupeKey: string,
    createFn: () => Promise<AgentAlert>,
  ): Promise<AgentAlert | null> {
    const lockKey = `lock:${dedupeKey}`;

    const existingLock = await this.cacheService.get<string>(lockKey);
    if (existingLock) {
      this.logger.debug(`Lock already held for ${dedupeKey}, skipping`);
      return null;
    }

    try {
      if (await this.alertExists(dedupeKey)) {
        return null;
      }
      return await createFn();
    } finally {
      await this.cacheService.del(lockKey);
    }
  }

  private async alertExists(dedupeKey: string): Promise<boolean> {
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.MAINTENANCE })
      .andWhere('alert.status IN (:...statuses)', {
        statuses: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED],
      })
      .andWhere('alert.metadata ->> :key = :value', {
        key: 'deduplicationKey',
        value: dedupeKey,
      })
      .getCount();

    if (count > 0) {
      await this.cacheService.set(dedupeKey, true, this.AI_CACHE_TTL);
      return true;
    }

    return false;
  }

  private async createAlert(
    siteId: number | null,
    organizationId: number | null,
    assetId: number | null,
    analysis: AgentAnalysisResult,
    scope: AlertScope,
  ): Promise<AgentAlert> {
    const alert = this.alertRepository.create({
      siteId,
      organizationId,
      assetId,
      agentType: AgentType.MAINTENANCE,
      severity: analysis.severity,
      message: analysis.message,
      aiAnalysis: analysis.aiAnalysis,
      actionRequired: analysis.actionRequired,
      metadata: analysis.metadata,
      status: AlertStatus.ACTIVE,
      scope,
    });

    return this.alertRepository.save(alert);
  }

  async getLastRunTime(): Promise<string | null> {
    return this.cacheService.get<string>(
      AGENT_CACHE_KEYS.LAST_RUN('maintenance', 0),
    );
  }

  async getActiveAlertCount(siteId?: number): Promise<number> {
    const query = this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.MAINTENANCE })
      .andWhere('alert.status = :status', { status: AlertStatus.ACTIVE });

    if (siteId) {
      query.andWhere('alert.siteId = :siteId', { siteId });
    }

    return query.getCount();
  }
}
