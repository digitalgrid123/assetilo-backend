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
  HealthMetrics,
  AlertMetadata,
  DEFAULT_THRESHOLDS,
  AgentAnalysisResult,
} from '../types/agent.types';
import { OpenAIService } from '../../shared/services/openai.service';

export type HealthAnalysisData = {
  type: string;
  count?: number;
  rate?: number;
  total?: number;
  affected?: string[];
  assetName?: string;
  assetTagId?: string;
  healthScore?: number;
  state?: string;
};

type HealthMetricsPayload = Record<string, string | number | string[]>;

@Injectable()
export class HealthAgentService {
  private readonly logger = new Logger(HealthAgentService.name);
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
      'AGENT_HEALTH_CHECK_ENABLED',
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
      `Health Agent initialized - AI: ${this.USE_AI_FOR_ALERTS ? 'ON' : 'OFF'}, Max calls: ${this.MAX_AI_CALLS_PER_RUN}`,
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
        sites.map((site) => this.analyzeSiteHealth(site.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Health agent: ${sites.length - failed} ok, ${failed} failed, ${this.aiCallCount} AI calls used`,
      );
    } catch (error) {
      this.logger.error(
        `Health agent cron error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  async analyzeSiteHealth(siteId: number): Promise<AgentAlert[]> {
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
          healthStatusId: true,
          assetStateId: true,
        },
        relations: ['healthStatus', 'assetState'],
      });

      if (assets.length === 0) return [];

      const metrics = this.calculateHealthMetrics(assets);
      const alerts: AgentAlert[] = [];

      if (
        metrics.criticalAssets > DEFAULT_THRESHOLDS.health.maxCriticalAssets
      ) {
        const dedupeKey = this.buildDedupeKey('critical_assets', siteId, {
          bucket: Math.floor(metrics.criticalAssets / 5),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'critical_assets',
                count: metrics.criticalAssets,
                total: metrics.totalAssets,
                healthScore: metrics.avgHealthScore,
              },
              AlertSeverity.HIGH,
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

      if (
        metrics.degradationRate > DEFAULT_THRESHOLDS.health.maxDegradationRate
      ) {
        const dedupeKey = this.buildDedupeKey('degradation', siteId, {
          bucket: Math.floor(metrics.degradationRate * 10),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const degradedAssets = assets
              .filter((a) => this.isAssetDegrading(a))
              .slice(0, 5)
              .map((a) => a.name);

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'degradation',
                rate: metrics.degradationRate,
                affected: degradedAssets,
              },
              AlertSeverity.MEDIUM,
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

      const failingAssets = assets.filter(
        (a) => this.getAssetHealthScore(a) < 40,
      );
      for (const asset of failingAssets.slice(0, 3)) {
        const score = this.getAssetHealthScore(asset);
        const dedupeKey = this.buildDedupeKey('asset_critical', siteId, {
          assetId: asset.id,
          scoreBucket: Math.floor(score / 10),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'asset_critical',
                assetName: asset.name,
                assetTagId: asset.assetTagId ?? undefined,
                healthScore: score,
                state: asset.assetState?.name,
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
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.HEALTH, siteId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Error analyzing health for site ${siteId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  async analyzeOrganizationHealth(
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
        sites.map((site) => this.analyzeSiteHealth(site.id)),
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
          healthStatusId: true,
          assetStateId: true,
        },
        relations: ['healthStatus', 'assetState'],
      });

      if (assets.length === 0) return alerts;

      const siteMetricsMap = new Map<
        number,
        { siteName: string; metrics: HealthMetrics }
      >();
      for (const site of sites) {
        const siteAssets = assets.filter((a) => a.siteId === site.id);
        if (siteAssets.length > 0) {
          siteMetricsMap.set(site.id, {
            siteName: site.name,
            metrics: this.calculateHealthMetrics(siteAssets),
          });
        }
      }

      const criticalSites = Array.from(siteMetricsMap.entries()).filter(
        ([, { metrics }]) =>
          metrics.criticalAssets >
            DEFAULT_THRESHOLDS.health.maxCriticalAssets ||
          metrics.degradationRate >
            DEFAULT_THRESHOLDS.health.maxDegradationRate,
      );

      if (criticalSites.length > 1) {
        const dedupeKey = this.buildDedupeKey(
          'org_critical_sites',
          organizationId,
          {
            bucket: Math.floor(criticalSites.length / 2),
          },
        );

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const siteSummaries = criticalSites.map(
              ([sid, { siteName, metrics }]) => ({
                siteId: sid,
                siteName,
                value: metrics.criticalAssets,
              }),
            );

            const avgHealth = Math.round(
              Array.from(siteMetricsMap.values()).reduce(
                (sum, { metrics }) => sum + metrics.avgHealthScore,
                0,
              ) / siteMetricsMap.size,
            );

            const analysis = await this.analyzeWithAI(
              organization.name,
              {
                type: 'org_critical_sites',
                count: criticalSites.length,
                total: sites.length,
                healthScore: avgHealth,
              },
              AlertSeverity.HIGH,
            );

            analysis.deduplicationKey = dedupeKey;
            analysis.metadata = {
              ...analysis.metadata,
              totalSites: sites.length,
              affectedSites: criticalSites.length,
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
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.HEALTH, organizationId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Error analyzing org health for org ${organizationId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    // Include today's date — same alert type can recur daily
    // but duplicate runs within the same day are blocked.
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
    const raw = JSON.stringify({ alertType, scopeId, today, ...extras });
    return `dedupe:health:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async tryCreateAlertWithLock(
    dedupeKey: string,
    createFn: () => Promise<AgentAlert>,
  ): Promise<AgentAlert | null> {
    const lockKey = `lock:${dedupeKey}`;

    // cacheService.set never throws — emulate NX with get-then-set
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
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.HEALTH })
      .andWhere('alert.status IN (:...statuses)', {
        statuses: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED],
      })
      .andWhere(
        `(alert.metadata IS NOT NULL AND JSON_UNQUOTE(JSON_EXTRACT(alert.metadata, '$.deduplicationKey')) = :key)`,
        { key: dedupeKey },
      )
      .getCount();

    if (count > 0) {
      await this.cacheService.set(dedupeKey, true, 86400); // 24 h
      return true;
    }
    return false;
  }

  private calculateHealthMetrics(assets: Asset[]): HealthMetrics {
    const totalAssets = assets.length;
    const degradedAssets = assets.filter((a) =>
      this.isAssetDegrading(a),
    ).length;
    const criticalAssets = assets.filter(
      (a) => this.getAssetHealthScore(a) < 40,
    ).length;
    const totalHealthScore = assets.reduce(
      (sum, a) => sum + this.getAssetHealthScore(a),
      0,
    );
    const avgHealthScore = totalAssets > 0 ? totalHealthScore / totalAssets : 0;
    const assetsNeedingRepair = assets.filter((a) => {
      const s = this.getAssetHealthScore(a);
      return s >= 40 && s < 70;
    }).length;
    const degradationRate = totalAssets > 0 ? degradedAssets / totalAssets : 0;

    return {
      totalAssets,
      degradedAssets,
      criticalAssets,
      avgHealthScore: Math.round(avgHealthScore),
      assetsNeedingRepair,
      degradationRate,
    };
  }

  private isAssetDegrading(asset: Asset): boolean {
    const healthScore = this.getAssetHealthScore(asset);
    const stateName = asset.assetState?.name?.toLowerCase() ?? '';
    return (
      healthScore < 60 &&
      (stateName.includes('warning') || stateName.includes('degraded'))
    );
  }

  private getAssetHealthScore(asset: Asset): number {
    const healthName = asset.healthStatus?.name?.toLowerCase() ?? '';
    if (healthName.includes('excellent')) return 95;
    if (healthName.includes('good')) return 85;
    if (healthName.includes('fair')) return 65;
    if (healthName.includes('poor')) return 45;
    if (healthName.includes('critical')) return 25;
    return 70;
  }

  private toMetricsPayload(data: HealthAnalysisData): HealthMetricsPayload {
    const payload: HealthMetricsPayload = { type: data.type };

    if (data.count !== undefined) payload.count = data.count;
    if (data.rate !== undefined) payload.rate = data.rate;
    if (data.total !== undefined) payload.total = data.total;
    if (data.affected !== undefined) payload.affected = data.affected;
    if (data.assetName !== undefined) payload.assetName = data.assetName;
    if (data.assetTagId !== undefined) payload.assetTagId = data.assetTagId;
    if (data.healthScore !== undefined) payload.healthScore = data.healthScore;
    if (data.state !== undefined) payload.state = data.state;

    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: HealthAnalysisData,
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
        agentType: 'Health & Performance Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.health,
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
          threshold:
            data.type === 'critical_assets'
              ? DEFAULT_THRESHOLDS.health.maxCriticalAssets
              : DEFAULT_THRESHOLDS.health.maxDegradationRate,
          trend: 'declining',
          estimatedImpact: this.estimateImpact(data),
          tasks: this.generateHealthTasks(data),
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

  private buildAICacheKey(data: HealthAnalysisData): string {
    const countBucket = data.count ? Math.floor(data.count / 5) : 0;
    const rateBucket = data.rate ? Math.floor(data.rate * 10) : 0;
    return `ai:health:${data.type}:c${countBucket}:r${rateBucket}`;
  }

  private determineSeverity(data: HealthAnalysisData): AlertSeverity {
    if (data.type === 'asset_critical') return AlertSeverity.CRITICAL;
    if (data.type === 'org_critical_sites') {
      const count = typeof data.count === 'number' ? data.count : 0;
      return count > 3 ? AlertSeverity.HIGH : AlertSeverity.MEDIUM;
    }
    if (
      (typeof data.count === 'number' && data.count > 10) ||
      (typeof data.rate === 'number' && data.rate > 0.3)
    )
      return AlertSeverity.HIGH;
    if (
      (typeof data.count === 'number' && data.count > 5) ||
      (typeof data.rate === 'number' && data.rate > 0.2)
    )
      return AlertSeverity.MEDIUM;
    return AlertSeverity.LOW;
  }

  private generateMessage(data: HealthAnalysisData): string {
    if (data.type === 'critical_assets') {
      const count = typeof data.count === 'number' ? data.count : 0;
      const total = typeof data.total === 'number' ? data.total : 1;
      return `${count} assets in critical condition (${Math.round((count / total) * 100)}% of inventory)`;
    }
    if (data.type === 'degradation') {
      const rate = typeof data.rate === 'number' ? data.rate : 0;
      const affected = Array.isArray(data.affected) ? data.affected.length : 0;
      return `Degradation at ${Math.round(rate * 100)}% rate affecting ${affected} assets`;
    }
    if (data.type === 'asset_critical') {
      return `${data.assetName ?? 'Asset'} (${data.assetTagId ?? 'N/A'}) at ${data.healthScore ?? 0}% health — ${data.state ?? 'unknown state'}`;
    }
    if (data.type === 'org_critical_sites') {
      const count = typeof data.count === 'number' ? data.count : 0;
      const total = typeof data.total === 'number' ? data.total : 1;
      return `${count}/${total} sites have critical health issues`;
    }
    return 'Health monitoring alert';
  }

  private extractAction(aiResponse: string): string {
    const actionMatch = aiResponse.match(/2\)\s*(.+?)(?=3\)|$)/is);
    if (actionMatch?.[1]) return actionMatch[1].trim();

    const keywordMatch = aiResponse.match(
      /action(?:\s+required)?:?\s*(.+?)(?=3\)|impact|$)/is,
    );
    if (keywordMatch?.[1]) return keywordMatch[1].trim();

    const recommendMatch = aiResponse.match(
      /recommend(?:ed)?:?\s*(.+?)(?=3\)|impact|$)/is,
    );
    if (recommendMatch?.[1]) return recommendMatch[1].trim();

    return aiResponse.substring(0, 300).trim();
  }

  private fallbackAnalysis(data: HealthAnalysisData): AgentAnalysisResult {
    const severity = this.determineSeverity(data);
    const actionMessages: Record<AlertSeverity, string> = {
      [AlertSeverity.CRITICAL]:
        'Schedule immediate inspection within 24 hours. Prepare maintenance resources.',
      [AlertSeverity.HIGH]:
        'Review affected assets within 48 hours. Schedule maintenance review.',
      [AlertSeverity.MEDIUM]:
        'Monitor asset health trends. Schedule preventive maintenance within 1 week.',
      [AlertSeverity.LOW]:
        'Continue monitoring. Review during next scheduled maintenance cycle.',
    };

    return {
      severity,
      message: this.generateMessage(data),
      aiAnalysis: `Rule-based assessment: ${this.generateMessage(data)}. Immediate action recommended for ${severity} severity alerts.`,
      actionRequired: actionMessages[severity],
      metadata: {
        metricValue:
          typeof data.count === 'number'
            ? data.count
            : typeof data.rate === 'number'
              ? data.rate
              : 0,
        trend: 'degrading',
        estimatedImpact: this.estimateImpact(data),
        tasks: this.generateHealthTasks(data),
      },
    };
  }

  private estimateImpact(data: HealthAnalysisData): string {
    if (data.type === 'asset_critical') {
      return 'Critical - Potential immediate failure';
    }

    const rate = typeof data.rate === 'number' ? data.rate : 0;
    if (rate > 0.3) return 'High - Site-wide performance degradation';
    if (rate > 0.1) return 'Medium - Minor health issues';
    return 'Low - Monitored degradation';
  }

  private generateHealthTasks(
    data: HealthAnalysisData,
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

    if (data.type === 'asset_critical') {
      tasks.push({
        id: `health-task-${Date.now()}-1`,
        title: `Repair ${data.assetName || 'asset'}`,
        info: `Health score: ${data.healthScore}%`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (
      data.type === 'critical_assets' ||
      data.type === 'org_critical_sites'
    ) {
      tasks.push({
        id: `health-task-${Date.now()}-2`,
        title: 'Schedule preventive maintenance',
        info: `${data.count ?? 0} critical assets identified`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'degradation') {
      tasks.push({
        id: `health-task-${Date.now()}-3`,
        title: 'Review degrading assets',
        info: `${Math.round((data.rate ?? 0) * 100)}% degradation rate`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    if (tasks.length === 0) {
      tasks.push({
        id: `health-task-${Date.now()}-general`,
        title: 'General health review',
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
      agentType: AgentType.HEALTH,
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

    // Mark dedup key in cache BEFORE saving so concurrent calls see it immediately
    if (analysis.deduplicationKey) {
      await this.cacheService.set(analysis.deduplicationKey, true, 86400); // 24 h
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
      `Health alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
