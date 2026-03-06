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

/** Typed metrics payload sent to the AI prompt — avoids `metrics: data as any` */
type HealthMetricsPayload = Record<
  string,
  string | number | string[] | undefined
>;

@Injectable()
export class HealthAgentService {
  private readonly logger = new Logger(HealthAgentService.name);
  private readonly enabled: boolean;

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
    this.logger.log('Health Agent initialized');
  }

  // ─── Scheduled check ──────────────────────────────────────────────────────────

  @Cron('*/15 * * * *')
  async runScheduledCheck(): Promise<void> {
    if (!this.enabled) return;

    try {
      const sites = await this.siteRepository.find({
        select: ['id'],
        take: 100,
      });
      // Isolate per-site errors so one failure doesn't kill the entire run
      const results = await Promise.allSettled(
        sites.map((site) => this.analyzeSiteHealth(site.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Health agent: ${sites.length - failed} ok, ${failed} failed`,
      );
    } catch (error) {
      this.logger.error(
        `Health agent cron error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  // ─── Site-level analysis ──────────────────────────────────────────────────────

  async analyzeSiteHealth(siteId: number): Promise<AgentAlert[]> {
    try {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        select: ['id', 'name'],
      });
      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        select: ['id', 'name', 'assetTagId', 'healthStatusId', 'assetStateId'],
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
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'critical_assets',
            count: metrics.criticalAssets,
            total: metrics.totalAssets,
            healthScore: metrics.avgHealthScore,
          });
          analysis.deduplicationKey = dedupeKey;
          alerts.push(
            await this.createAlert(
              siteId,
              null,
              null,
              analysis,
              AlertScope.SITE,
            ),
          );
        }
      }

      if (
        metrics.degradationRate > DEFAULT_THRESHOLDS.health.maxDegradationRate
      ) {
        const dedupeKey = this.buildDedupeKey('degradation', siteId, {
          bucket: Math.floor(metrics.degradationRate * 10),
        });
        if (!(await this.alertExists(dedupeKey))) {
          const degradedAssets = assets
            .filter((a) => this.isAssetDegrading(a))
            .slice(0, 5)
            .map((a) => a.name);

          const analysis = await this.analyzeWithAI(site.name, {
            type: 'degradation',
            rate: metrics.degradationRate,
            affected: degradedAssets,
          });
          analysis.deduplicationKey = dedupeKey;
          alerts.push(
            await this.createAlert(
              siteId,
              null,
              null,
              analysis,
              AlertScope.SITE,
            ),
          );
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
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'asset_critical',
            assetName: asset.name,
            assetTagId: asset.assetTagId ?? undefined,
            healthScore: score,
            state: asset.assetState?.name,
          });
          analysis.deduplicationKey = dedupeKey;
          alerts.push(
            await this.createAlert(
              siteId,
              null,
              asset.id,
              analysis,
              AlertScope.SITE,
            ),
          );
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

  // ─── Global / org-level analysis ─────────────────────────────────────────────

  async analyzeOrganizationHealth(
    organizationId: number,
  ): Promise<AgentAlert[]> {
    try {
      const organization = await this.organizationRepository.findOne({
        where: { id: organizationId },
        select: ['id', 'name'],
      });
      if (!organization) return [];

      const sites = await this.siteRepository.find({
        where: { organizationId },
        select: ['id', 'name'],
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
        select: ['id', 'siteId', 'healthStatusId', 'assetStateId'],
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

        if (!(await this.alertExists(dedupeKey))) {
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

          const analysis = await this.analyzeWithAI(organization.name, {
            type: 'org_critical_sites',
            count: criticalSites.length,
            total: sites.length,
            healthScore: avgHealth,
          });

          analysis.deduplicationKey = dedupeKey;
          analysis.metadata = {
            ...analysis.metadata,
            totalSites: sites.length,
            affectedSites: criticalSites.length,
            siteSummaries,
          };

          alerts.push(
            await this.createAlert(
              null,
              organizationId,
              null,
              analysis,
              AlertScope.GLOBAL,
            ),
          );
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

  // ─── Deduplication ────────────────────────────────────────────────────────────

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    const raw = JSON.stringify({ alertType, scopeId, ...extras });
    return `dedupe:health:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async alertExists(dedupeKey: string): Promise<boolean> {
    // Fast path: cache hit (TTL slightly under cron interval)
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    // Slow path: query DB via JSON_EXTRACT on the metadata column
    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.HEALTH })
      .andWhere('alert.status IN (:...statuses)', {
        statuses: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED],
      })
      .andWhere(`JSON_EXTRACT(alert.metadata, '$.deduplicationKey') = :key`, {
        key: dedupeKey,
      })
      .getCount();

    if (count > 0) {
      await this.cacheService.set(dedupeKey, true, 840);
      return true;
    }
    return false;
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────────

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

  /**
   * Convert HealthAnalysisData to a plain typed payload for the prompt builder.
   * Avoids `data as any` by building an explicit Record.
   */
  private toMetricsPayload(data: HealthAnalysisData): HealthMetricsPayload {
    const payload: HealthMetricsPayload = { type: data.type };
    if (data.count !== undefined) payload['count'] = data.count;
    if (data.rate !== undefined) payload['rate'] = data.rate;
    if (data.total !== undefined) payload['total'] = data.total;
    if (data.affected !== undefined) payload['affected'] = data.affected;
    if (data.assetName !== undefined) payload['assetName'] = data.assetName;
    if (data.assetTagId !== undefined) payload['assetTagId'] = data.assetTagId;
    if (data.healthScore !== undefined)
      payload['healthScore'] = data.healthScore;
    if (data.state !== undefined) payload['state'] = data.state;
    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: HealthAnalysisData,
  ): Promise<AgentAnalysisResult> {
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
        max_tokens: 300,
        temperature: 0.3,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content:
              'Analyze and provide: 1) summary (1 sentence) 2) action required (1 sentence) 3) impact if ignored (1 sentence)',
          },
        ],
      });

      if (completion.usage?.total_tokens) {
        this.openaiService.trackTokenUsage(completion.usage.total_tokens);
      }

      const aiResponse = completion.choices[0]?.message?.content ?? '';

      return {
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
          trend: 'degrading',
          estimatedImpact: 'Medium to High',
        },
      };
    } catch (error) {
      this.logger.error(
        `AI analysis error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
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
    const actionMatch = aiResponse.match(/action required?:?\s*([^.\n]+)/i);
    if (actionMatch?.[1]) return actionMatch[1].trim();
    const recommendMatch = aiResponse.match(/recommend(?:ed)?:?\s*([^.\n]+)/i);
    if (recommendMatch?.[1]) return recommendMatch[1].trim();
    return aiResponse.split(/[.\n]/)[0].substring(0, 200);
  }

  private fallbackAnalysis(data: HealthAnalysisData): AgentAnalysisResult {
    return {
      severity: this.determineSeverity(data),
      message: this.generateMessage(data),
      aiAnalysis: 'AI analysis unavailable. Rule-based assessment applied.',
      actionRequired: 'Schedule immediate inspection and maintenance review.',
      metadata: {
        metricValue:
          typeof data.count === 'number'
            ? data.count
            : typeof data.rate === 'number'
              ? data.rate
              : 0,
        trend: 'degrading',
        estimatedImpact: 'Medium',
      },
    };
  }

  private async createAlert(
    siteId: number | null,
    organizationId: number | null,
    assetId: number | null,
    analysis: AgentAnalysisResult,
    scope: AlertScope,
  ): Promise<AgentAlert> {
    // Build a fully-typed metadata object — no `as any` needed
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

    const saved = await this.alertRepository.save(alert);

    if (analysis.deduplicationKey) {
      await this.cacheService.set(analysis.deduplicationKey, true, 840);
    }
    if (siteId)
      await this.cacheService.delPattern(`agent:alerts:site:${siteId}:*`);
    if (organizationId)
      await this.cacheService.delPattern(
        `agent:alerts:org:${organizationId}:*`,
      );

    this.logger.log(
      `Health alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
