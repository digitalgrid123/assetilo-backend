import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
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
import {
  ComplianceMetrics,
  AlertMetadata,
  DEFAULT_THRESHOLDS,
  AgentAnalysisResult,
} from '../types/agent.types';
import { OpenAIService } from '../../shared/services/openai.service';

export type ComplianceAnalysisData = {
  type: string;
  count?: number;
  rate?: number;
  total?: number;
  expiringSoon?: number;
  expired?: number;
  affected?: string[];
  assetName?: string;
  assetTagId?: string;
  daysUntilExpiry?: number;
  complianceStatus?: string;
};

type ComplianceMetricsPayload = Record<string, string | number | string[]>;

@Injectable()
export class ComplianceAgentService {
  private readonly logger = new Logger(ComplianceAgentService.name);
  private readonly enabled: boolean;
  private aiCallCount = 0;
  private readonly MAX_AI_CALLS_PER_RUN: number;
  private readonly USE_AI_FOR_ALERTS: boolean;
  private readonly AI_CACHE_TTL = 7200; // 2 hours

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
      'AGENT_COMPLIANCE_CHECK_ENABLED',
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
      `Compliance Agent initialized - AI: ${this.USE_AI_FOR_ALERTS ? 'ON' : 'OFF'}, Max calls: ${this.MAX_AI_CALLS_PER_RUN}`,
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
        sites.map((site) => this.analyzeSiteCompliance(site.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Compliance agent: ${sites.length - failed} ok, ${failed} failed, ${this.aiCallCount} AI calls used`,
      );
    } catch (error) {
      this.logger.error(
        `Compliance agent cron error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  async analyzeSiteCompliance(siteId: number): Promise<AgentAlert[]> {
    try {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        select: { id: true, name: true },
      });
      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        select: {
          id: true,
          name: true,
          assetTagId: true,
          complianceStatusId: true,
          warrantyExpiry: true,
        },
        relations: ['complianceStatus'],
      });

      if (assets.length === 0) return [];

      const metrics = this.calculateComplianceMetrics(assets);
      const alerts: AgentAlert[] = [];

      // Alert: Low compliance rate
      if (
        metrics.complianceRate < DEFAULT_THRESHOLDS.compliance.minComplianceRate
      ) {
        const dedupeKey = this.buildDedupeKey('low_compliance', siteId, {
          bucket: Math.floor(metrics.complianceRate * 10),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'low_compliance',
              rate: metrics.complianceRate,
              total: metrics.totalAssets,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'low_compliance',
                rate: metrics.complianceRate,
                total: metrics.totalAssets,
                count: metrics.nonCompliantAssets,
              },
              severity,
            );
            analysis.deduplicationKey = dedupeKey;
            return await this.createAlert(
              siteId,
              null,
              null,
              analysis,
              AlertScope.SITE,
            );
          },
        );

        if (alertCreated) {
          alerts.push(alertCreated);
        }
      }

      // Alert: Assets with warranty expiring soon (within 30 days)
      const expiringSoon = assets.filter(
        (a) =>
          this.getDaysUntilExpiry(a) <= 30 && this.getDaysUntilExpiry(a) > 0,
      );

      if (expiringSoon.length > 3) {
        const dedupeKey = this.buildDedupeKey('expiring_soon', siteId, {
          bucket: Math.floor(expiringSoon.length / 3),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'expiring_soon',
              count: expiringSoon.length,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'expiring_soon',
                expiringSoon: expiringSoon.length,
                affected: expiringSoon.slice(0, 5).map((a) => a.name),
              },
              severity,
            );
            analysis.deduplicationKey = dedupeKey;
            return await this.createAlert(
              siteId,
              null,
              null,
              analysis,
              AlertScope.SITE,
            );
          },
        );

        if (alertCreated) {
          alerts.push(alertCreated);
        }
      }

      // Alert: Individual critical compliance issues
      const criticalAssets = assets.filter((a) => this.isCriticalCompliance(a));

      for (const asset of criticalAssets.slice(0, 3)) {
        const dedupeKey = this.buildDedupeKey(
          'asset_critical_compliance',
          siteId,
          {
            assetId: asset.id,
          },
        );

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'asset_critical_compliance',
                assetName: asset.name,
                assetTagId: asset.assetTagId ?? undefined,
                daysUntilExpiry: this.getDaysUntilExpiry(asset),
                complianceStatus: asset.complianceStatus?.name,
              },
              AlertSeverity.CRITICAL,
            );
            analysis.deduplicationKey = dedupeKey;
            return await this.createAlert(
              siteId,
              null,
              asset.id,
              analysis,
              AlertScope.SITE,
            );
          },
        );

        if (alertCreated) {
          alerts.push(alertCreated);
        }
      }

      await this.cacheService.set(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.COMPLIANCE, siteId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Error analyzing compliance for site ${siteId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  async analyzeOrganizationCompliance(
    organizationId: number,
  ): Promise<AgentAlert[]> {
    try {
      const organization = await this.organizationRepository.findOne({
        where: { id: organizationId },
        select: { id: true, name: true },
      });
      if (!organization) return [];

      const sites = await this.siteRepository.find({
        where: { organizationId },
        select: { id: true, name: true },
      });
      if (sites.length === 0) return [];

      const alerts: AgentAlert[] = [];

      const siteResults = await Promise.allSettled(
        sites.map((site) => this.analyzeSiteCompliance(site.id)),
      );
      siteResults.forEach((r) => {
        if (r.status === 'fulfilled') alerts.push(...r.value);
      });

      const siteIds = sites.map((s) => s.id);
      const assets = await this.assetRepository.find({
        where: { siteId: In(siteIds), isActive: true },
        select: {
          id: true,
          siteId: true,
          complianceStatusId: true,
          warrantyExpiry: true,
        },
        relations: ['complianceStatus'],
      });

      if (assets.length === 0) return alerts;

      const siteMetricsMap = new Map<
        number,
        { siteName: string; metrics: ComplianceMetrics }
      >();
      for (const site of sites) {
        const siteAssets = assets.filter((a) => a.siteId === site.id);
        if (siteAssets.length > 0) {
          siteMetricsMap.set(site.id, {
            siteName: site.name,
            metrics: this.calculateComplianceMetrics(siteAssets),
          });
        }
      }

      const lowComplianceSites = Array.from(siteMetricsMap.entries()).filter(
        ([, { metrics }]) =>
          metrics.complianceRate <
          DEFAULT_THRESHOLDS.compliance.minComplianceRate,
      );

      if (lowComplianceSites.length > 1) {
        const dedupeKey = this.buildDedupeKey(
          'org_low_compliance',
          organizationId,
          {
            bucket: Math.floor(lowComplianceSites.length / 2),
          },
        );

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const siteSummaries = lowComplianceSites.map(
              ([sid, { siteName, metrics }]) => ({
                siteId: sid,
                siteName,
                value: Math.round(metrics.complianceRate * 100),
              }),
            );

            const orgMetrics = this.calculateComplianceMetrics(assets);

            const severity = this.determineSeverity({
              type: 'org_low_compliance',
              rate: orgMetrics.complianceRate,
            });

            const analysis = await this.analyzeWithAI(
              organization.name,
              {
                type: 'org_low_compliance',
                rate: orgMetrics.complianceRate,
                total: assets.length,
                count: orgMetrics.nonCompliantAssets,
              },
              severity,
            );

            analysis.deduplicationKey = dedupeKey;
            analysis.metadata = {
              ...analysis.metadata,
              totalSites: sites.length,
              affectedSites: lowComplianceSites.length,
              siteSummaries,
            };

            return await this.createAlert(
              null,
              organizationId,
              null,
              analysis,
              AlertScope.GLOBAL,
            );
          },
        );

        if (alertCreated) {
          alerts.push(alertCreated);
        }
      }

      await this.cacheService.set(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.COMPLIANCE, organizationId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Error analyzing org compliance for org ${organizationId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    // Include today's date so the same alert type can recur daily,
    // but duplicate runs within the same day are blocked.
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
    const raw = JSON.stringify({ alertType, scopeId, today, ...extras });
    return `dedupe:compliance:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async tryCreateAlertWithLock(
    dedupeKey: string,
    createFn: () => Promise<AgentAlert>,
  ): Promise<AgentAlert | null> {
    const lockKey = `lock:${dedupeKey}`;

    // cacheService.set does NOT throw if key exists — emulate NX with get-then-set
    const existingLock = await this.cacheService.get<string>(lockKey);
    if (existingLock) {
      this.logger.debug(`Lock already held for ${dedupeKey}, skipping`);
      return null;
    }
    await this.cacheService.set(lockKey, 'locked', 30);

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
    // Cache hit — fastest path, avoids DB round-trip
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    // DB fallback — checks active/acknowledged alerts with this dedup key in metadata
    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.COMPLIANCE })
      .andWhere('alert.status IN (:...statuses)', {
        statuses: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED],
      })
      .andWhere(
        `(alert.metadata IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(alert.metadata, '$.deduplicationKey')) = :key)`,
        { key: dedupeKey },
      )
      .getCount();

    if (count > 0) {
      // Cache for 24 h so repeated runs in the same day are blocked without DB hits
      await this.cacheService.set(dedupeKey, true, 86400);
      return true;
    }
    return false;
  }

  private calculateComplianceMetrics(assets: Asset[]): ComplianceMetrics {
    const totalAssets = assets.length;

    const compliantAssets = assets.filter((a) => {
      const statusName = a.complianceStatus?.name?.toLowerCase() ?? '';
      return (
        statusName.includes('compliant') ||
        statusName.includes('approved') ||
        statusName.includes('passed') ||
        statusName.includes('conforming')
      );
    }).length;

    const nonCompliantAssets = totalAssets - compliantAssets;
    const complianceRate = totalAssets > 0 ? compliantAssets / totalAssets : 0;

    // Count assets with warranty expiring soon (within 30 days)
    const expiringSoon = assets.filter(
      (a) => this.getDaysUntilExpiry(a) <= 30 && this.getDaysUntilExpiry(a) > 0,
    ).length;

    // Count assets with expired warranty
    const expiredAssets = assets.filter(
      (a) => this.getDaysUntilExpiry(a) < 0,
    ).length;

    return {
      totalAssets,
      compliantAssets,
      nonCompliantAssets,
      complianceRate,
      expiringSoon,
      expiredAssets,
    };
  }

  private getDaysUntilExpiry(asset: Asset): number {
    if (!asset.warrantyExpiry) return 999; // No warranty expiry = far future

    const now = new Date();
    const expiry = new Date(asset.warrantyExpiry);
    const diffMs = expiry.getTime() - now.getTime();
    return Math.ceil(diffMs / 86_400_000);
  }

  private isCriticalCompliance(asset: Asset): boolean {
    const daysUntil = this.getDaysUntilExpiry(asset);
    const statusName = asset.complianceStatus?.name?.toLowerCase() ?? '';

    // Critical if: warranty expired OR expiring within 7 days OR non-compliant status
    return (
      daysUntil < 0 ||
      daysUntil <= 7 ||
      statusName.includes('non-compliant') ||
      statusName.includes('failed') ||
      statusName.includes('rejected')
    );
  }

  private toMetricsPayload(
    data: ComplianceAnalysisData,
  ): ComplianceMetricsPayload {
    const payload: ComplianceMetricsPayload = { type: data.type };

    if (data.count !== undefined) payload.count = data.count;
    if (data.rate !== undefined) payload.rate = data.rate;
    if (data.total !== undefined) payload.total = data.total;
    if (data.expiringSoon !== undefined)
      payload.expiringSoon = data.expiringSoon;
    if (data.expired !== undefined) payload.expired = data.expired;
    if (data.affected !== undefined) payload.affected = data.affected;
    if (data.assetName !== undefined) payload.assetName = data.assetName;
    if (data.assetTagId !== undefined) payload.assetTagId = data.assetTagId;
    if (data.daysUntilExpiry !== undefined)
      payload.daysUntilExpiry = data.daysUntilExpiry;
    if (data.complianceStatus !== undefined)
      payload.complianceStatus = data.complianceStatus;

    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: ComplianceAnalysisData,
    severity: AlertSeverity,
  ): Promise<AgentAnalysisResult> {
    if (severity === AlertSeverity.LOW) {
      this.logger.debug('Low severity - using fallback analysis');
      return this.fallbackAnalysis(data);
    }

    if (!this.USE_AI_FOR_ALERTS) {
      this.logger.debug('AI disabled - using fallback analysis');
      return this.fallbackAnalysis(data);
    }

    if (this.aiCallCount >= this.MAX_AI_CALLS_PER_RUN) {
      this.logger.warn(
        `AI call limit reached (${this.MAX_AI_CALLS_PER_RUN}) - using fallback`,
      );
      return this.fallbackAnalysis(data);
    }

    const cacheKey = this.buildAICacheKey(data);
    const cached = await this.cacheService.get<AgentAnalysisResult>(cacheKey);
    if (cached) {
      this.logger.debug(`Using cached AI analysis for ${data.type}`);
      return cached;
    }

    try {
      const prompt = PromptBuilder.buildAgentPrompt({
        agentType: 'Compliance Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.compliance,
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
              'Analyze briefly: 1) issue 2) action 3) impact. Max 3 sentences each.',
          },
        ],
      });

      this.aiCallCount++;

      if (!completion.choices?.[0]?.message?.content) {
        this.logger.warn('Invalid OpenAI response structure, using fallback');
        return this.fallbackAnalysis(data);
      }

      if (completion.usage?.total_tokens) {
        this.openaiService.trackTokenUsage(completion.usage.total_tokens);
      }

      const aiResponse = completion.choices[0].message.content;

      const result: AgentAnalysisResult = {
        severity: this.determineSeverity(data),
        message: this.generateMessage(data),
        aiAnalysis: aiResponse,
        actionRequired: this.extractAction(aiResponse),
        metadata: {
          metricValue:
            typeof data.count === 'number'
              ? data.count
              : typeof data.rate === 'number'
                ? data.rate
                : 0,
          threshold: DEFAULT_THRESHOLDS.compliance.minComplianceRate,
          trend: 'declining',
          estimatedImpact: this.estimateImpact(data),
          tasks: this.generateComplianceTasks(data),
        },
      };

      await this.cacheService.set(cacheKey, result, this.AI_CACHE_TTL);

      return result;
    } catch (error) {
      this.logger.error(
        `AI analysis error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
  }

  private buildAICacheKey(data: ComplianceAnalysisData): string {
    const rateBucket = data.rate ? Math.floor(data.rate * 10) : 0;
    const countBucket = data.count ? Math.floor(data.count / 5) : 0;
    return `ai:compliance:${data.type}:r${rateBucket}:c${countBucket}`;
  }

  private determineSeverity(data: ComplianceAnalysisData): AlertSeverity {
    if (data.type === 'asset_critical_compliance')
      return AlertSeverity.CRITICAL;

    if (data.type === 'low_compliance' || data.type === 'org_low_compliance') {
      const rate = typeof data.rate === 'number' ? data.rate : 1;
      if (rate < 0.5) return AlertSeverity.CRITICAL;
      if (rate < 0.7) return AlertSeverity.HIGH;
      return AlertSeverity.MEDIUM;
    }

    if (data.type === 'expiring_soon') {
      const count =
        typeof data.expiringSoon === 'number' ? data.expiringSoon : 0;
      if (count > 10) return AlertSeverity.HIGH;
      if (count > 5) return AlertSeverity.MEDIUM;
      return AlertSeverity.LOW;
    }

    return AlertSeverity.MEDIUM;
  }

  private generateMessage(data: ComplianceAnalysisData): string {
    if (data.type === 'low_compliance') {
      const rate = typeof data.rate === 'number' ? data.rate : 0;
      const count = typeof data.count === 'number' ? data.count : 0;
      return `Compliance rate at ${Math.round(rate * 100)}% with ${count} non-compliant assets`;
    }

    if (data.type === 'org_low_compliance') {
      const rate = typeof data.rate === 'number' ? data.rate : 0;
      return `Org-wide compliance at ${Math.round(rate * 100)}% — below target across multiple sites`;
    }

    if (data.type === 'expiring_soon') {
      const count =
        typeof data.expiringSoon === 'number' ? data.expiringSoon : 0;
      return `${count} asset warranty certifications expiring within 30 days`;
    }

    if (data.type === 'asset_critical_compliance') {
      const days =
        typeof data.daysUntilExpiry === 'number' ? data.daysUntilExpiry : 0;
      if (days < 0) {
        return `${data.assetName ?? 'Asset'} (${data.assetTagId ?? 'N/A'}) warranty expired ${Math.abs(days)} days ago`;
      }
      return `${data.assetName ?? 'Asset'} (${data.assetTagId ?? 'N/A'}) warranty expires in ${days} days`;
    }

    return 'Compliance alert';
  }

  private extractAction(aiResponse: string): string {
    const actionMatch = aiResponse.match(/2\)\s*(.+?)(?=3\)|$)/is);
    if (actionMatch?.[1]) {
      return actionMatch[1].trim();
    }

    const keywordMatch = aiResponse.match(/action:?\s*(.+?)(?=3\)|impact|$)/is);
    if (keywordMatch?.[1]) {
      return keywordMatch[1].trim();
    }

    return aiResponse.substring(0, 300).trim();
  }

  private estimateImpact(data: ComplianceAnalysisData): string {
    if (data.type === 'asset_critical_compliance') {
      return 'Critical - Immediate compliance violation';
    }

    const rate = typeof data.rate === 'number' ? data.rate : 1;
    if (rate < 0.5) return 'High - Severe compliance risk';
    if (rate < 0.7) return 'Medium - Compliance degradation';
    return 'Low - Minor compliance issues';
  }

  private fallbackAnalysis(data: ComplianceAnalysisData): AgentAnalysisResult {
    const severity = this.determineSeverity(data);
    const actionMessages: Record<AlertSeverity, string> = {
      [AlertSeverity.CRITICAL]:
        'Schedule immediate compliance inspection and renewal within 24 hours. Halt operations if legally required.',
      [AlertSeverity.HIGH]:
        'Review and renew compliance certifications within 48 hours. Prepare documentation for inspection.',
      [AlertSeverity.MEDIUM]:
        'Schedule compliance review within 1 week. Update certifications and documentation.',
      [AlertSeverity.LOW]:
        'Monitor compliance status. Plan renewal during next quarterly review.',
    };

    return {
      severity,
      message: this.generateMessage(data),
      aiAnalysis: `Rule-based assessment: ${this.generateMessage(data)}. Compliance review and renewal recommended.`,
      actionRequired: actionMessages[severity],
      metadata: {
        metricValue:
          typeof data.count === 'number'
            ? data.count
            : typeof data.rate === 'number'
              ? data.rate
              : 0,
        trend: 'declining',
        estimatedImpact: this.estimateImpact(data),
        tasks: this.generateComplianceTasks(data),
      },
    };
  }

  private generateComplianceTasks(
    data: ComplianceAnalysisData,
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

    if (data.type === 'asset_critical_compliance') {
      tasks.push({
        id: `compliance-task-${Date.now()}-1`,
        title: `Renew warranty for ${data.assetName || 'asset'}`,
        info:
          (data.daysUntilExpiry ?? 0) < 0
            ? 'Already expired'
            : `Expiring in ${data.daysUntilExpiry} days`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (
      data.type === 'low_compliance' ||
      data.type === 'org_low_compliance'
    ) {
      tasks.push({
        id: `compliance-task-${Date.now()}-2`,
        title: 'Conduct compliance audit',
        info: `${Math.round((data.rate ?? 0) * 100)}% compliance rate`,
        status: 'pending',
        actionLabel: 'Approve',
      });
      tasks.push({
        id: `compliance-task-${Date.now()}-3`,
        title: 'Review non-compliant assets',
        info: `${data.count ?? 0} assets affected`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'expiring_soon') {
      tasks.push({
        id: `compliance-task-${Date.now()}-4`,
        title: 'Bulk warranty renewal',
        info: `${data.expiringSoon ?? 0} assets expiring soon`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    // If no specific tasks, add a general one
    if (tasks.length === 0) {
      tasks.push({
        id: `compliance-task-${Date.now()}-general`,
        title: 'General compliance review',
        info: 'Awaiting review',
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    return tasks;
  }

  private async createAlert(
    siteId: number | null,
    organizationId: number | null,
    assetId: number | null,
    analysis: AgentAnalysisResult,
    scope: AlertScope,
  ): Promise<AgentAlert> {
    const metadata: AlertMetadata = {
      ...analysis.metadata,
      deduplicationKey: analysis.deduplicationKey,
    };

    const alert = this.alertRepository.create({
      agentType: AgentType.COMPLIANCE,
      siteId: siteId ?? undefined,
      organizationId: organizationId ?? undefined,
      scope,
      assetId: assetId ?? undefined,
      severity: analysis.severity,
      message: analysis.message,
      aiAnalysis: analysis.aiAnalysis,
      actionRequired: analysis.actionRequired,
      status: AlertStatus.ACTIVE,
      metadata,
    });

    // Mark dedup key in cache BEFORE saving so any concurrent call sees it immediately
    if (analysis.deduplicationKey) {
      await this.cacheService.set(analysis.deduplicationKey, true, 86400);
    }

    const saved = await this.alertRepository.save(alert);

    const cacheInvalidations: Promise<number>[] = [];
    if (siteId) {
      cacheInvalidations.push(
        this.cacheService.delPattern(`agent:alerts:site:${siteId}:*`),
      );
    }
    if (organizationId) {
      cacheInvalidations.push(
        this.cacheService.delPattern(`agent:alerts:org:${organizationId}:*`),
      );
    }

    await Promise.all(cacheInvalidations);

    this.logger.log(
      `Compliance alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
