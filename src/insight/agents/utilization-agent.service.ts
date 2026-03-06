import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import OpenAI from 'openai';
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
  UtilizationMetrics,
  AlertMetadata,
  DEFAULT_THRESHOLDS,
  AgentAnalysisResult,
} from '../types/agent.types';

// FIX: Rename the entity import to `AssetLocation` to prevent a name collision
// with the built-in DOM `Location` global. When TypeScript sees a bare `Location`
// it resolves to the DOM type (which is `any` in this context), causing:
//   - @typescript-eslint/no-unsafe-return
//   - @typescript-eslint/no-redundant-type-constituents
// Using an alias makes the entity type unambiguous and fully typed.
import { Location as AssetLocation } from '../../global-attributes/entities/location.entity';

interface UtilizationAnalysisData {
  type:
    | 'low_utilization'
    | 'inactive_assets'
    | 'asset_underutilized'
    | 'org_low_utilization';
  utilizationRate?: number;
  totalAssets?: number;
  utilizedAssets?: number;
  inactiveAssets?: number;
  count?: number;
  assets?: Array<{ name: string; location?: string; daysSinceUpdate: number }>;
  assetName?: string;
  assetTagId?: string;
  location?: string;
  daysSinceUpdate?: number;
}

/** Plain serialisable payload for the prompt builder — no `as any` needed */
type UtilMetricsPayload = Record<
  string,
  | string
  | number
  | Array<{ name: string; location?: string; daysSinceUpdate: number }>
  | undefined
>;

@Injectable()
export class UtilizationAgentService {
  private readonly logger = new Logger(UtilizationAgentService.name);
  private readonly openai: OpenAI;

  constructor(
    @InjectRepository(Asset) private assetRepository: Repository<Asset>,
    @InjectRepository(Site) private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(AgentAlert)
    private alertRepository: Repository<AgentAlert>,
    private cacheService: CacheService,
    private configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY'),
    });
    this.logger.log('Utilization Agent initialized');
  }

  @Cron('*/15 * * * *')
  async runScheduledCheck(): Promise<void> {
    try {
      const sites = await this.siteRepository.find({
        select: ['id'],
        take: 100,
      });
      const results = await Promise.allSettled(
        sites.map((s) => this.analyzeSiteUtilization(s.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Utilization agent: ${sites.length - failed} ok, ${failed} failed`,
      );
    } catch (error) {
      this.logger.error(
        `Utilization cron error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  async analyzeSiteUtilization(siteId: number): Promise<AgentAlert[]> {
    try {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        select: ['id', 'name'],
      });
      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        select: [
          'id',
          'name',
          'assetTagId',
          'assignedToId',
          'currentValue',
          'updatedAt',
          'createdAt',
        ],
        relations: ['location'],
      });

      if (assets.length === 0) return [];

      const metrics = this.calculateUtilizationMetrics(assets);
      const alerts: AgentAlert[] = [];

      if (
        metrics.utilizationRate <
        DEFAULT_THRESHOLDS.utilization.minUtilizationRate
      ) {
        const dedupeKey = this.buildDedupeKey('low_utilization', siteId, {
          bucket: Math.floor(metrics.utilizationRate * 10),
        });
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'low_utilization',
            utilizationRate: metrics.utilizationRate,
            totalAssets: metrics.totalAssets,
            utilizedAssets: metrics.utilizedAssets,
            inactiveAssets: metrics.inactiveAssets,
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

      const longInactive = assets.filter(
        (a) =>
          this.getDaysSinceUpdate(a) >
          DEFAULT_THRESHOLDS.utilization.maxInactiveDays,
      );

      if (longInactive.length > 5) {
        const dedupeKey = this.buildDedupeKey('inactive_assets', siteId, {
          bucket: Math.floor(longInactive.length / 5),
        });
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'inactive_assets',
            count: longInactive.length,
            assets: longInactive.slice(0, 5).map((a) => ({
              name: a.name,
              // FIX: extractLocationName now takes `AssetLocation` — fully typed
              location: this.extractLocationName(a.location),
              daysSinceUpdate: this.getDaysSinceUpdate(a),
            })),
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

      const underutilized = assets.filter(
        (a) => !a.assignedToId && this.isHighValueAsset(a),
      );

      for (const asset of underutilized.slice(0, 3)) {
        const dedupeKey = this.buildDedupeKey('asset_underutilized', siteId, {
          assetId: asset.id,
        });
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'asset_underutilized',
            assetName: asset.name,
            assetTagId: asset.assetTagId ?? undefined,
            location: this.extractLocationName(asset.location),
            daysSinceUpdate: this.getDaysSinceUpdate(asset),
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
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.UTILIZATION, siteId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Utilization site ${siteId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  async analyzeOrganizationUtilization(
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
        sites.map((s) => this.analyzeSiteUtilization(s.id)),
      );
      siteResults.forEach((r) => {
        if (r.status === 'fulfilled') alerts.push(...r.value);
      });

      const siteIds = sites.map((s) => s.id);
      const assets = await this.assetRepository.find({
        where: { siteId: In(siteIds), isActive: true },
        select: [
          'id',
          'siteId',
          'assignedToId',
          'currentValue',
          'updatedAt',
          'createdAt',
        ],
      });

      if (assets.length === 0) return alerts;

      const siteUtilMap = new Map<number, { siteName: string; rate: number }>();
      for (const site of sites) {
        const siteAssets = assets.filter((a) => a.siteId === site.id);
        if (siteAssets.length > 0) {
          const m = this.calculateUtilizationMetrics(siteAssets);
          siteUtilMap.set(site.id, {
            siteName: site.name,
            rate: m.utilizationRate,
          });
        }
      }

      const underutilizedSites = Array.from(siteUtilMap.entries()).filter(
        ([, { rate }]) =>
          rate < DEFAULT_THRESHOLDS.utilization.minUtilizationRate,
      );

      if (underutilizedSites.length > 1) {
        const dedupeKey = this.buildDedupeKey(
          'org_low_utilization',
          organizationId,
          { bucket: Math.floor(underutilizedSites.length / 2) },
        );

        if (!(await this.alertExists(dedupeKey))) {
          const orgMetrics = this.calculateUtilizationMetrics(assets);
          const siteSummaries = underutilizedSites.map(
            ([sid, { siteName, rate }]) => ({
              siteId: sid,
              siteName,
              value: Math.round(rate * 100),
            }),
          );

          const analysis = await this.analyzeWithAI(organization.name, {
            type: 'org_low_utilization',
            utilizationRate: orgMetrics.utilizationRate,
            totalAssets: orgMetrics.totalAssets,
            utilizedAssets: orgMetrics.utilizedAssets,
            inactiveAssets: orgMetrics.inactiveAssets,
          });
          analysis.deduplicationKey = dedupeKey;
          analysis.metadata = {
            ...analysis.metadata,
            totalSites: sites.length,
            affectedSites: underutilizedSites.length,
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
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.UTILIZATION, organizationId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Utilization org ${organizationId}: ${error instanceof Error ? error.message : 'Unknown'}`,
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
    return `dedupe:util:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async alertExists(dedupeKey: string): Promise<boolean> {
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.UTILIZATION })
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

  /**
   * FIX: Parameter typed as `AssetLocation` (the entity alias) instead of
   * `Location` (the DOM global). This resolves:
   *   - @typescript-eslint/no-unsafe-return  (was returning `any`)
   *   - @typescript-eslint/no-redundant-type-constituents  (`Location` acted as `any`
   *     and swallowed `null | undefined` from the union)
   */
  private extractLocationName(
    location: AssetLocation | null | undefined,
  ): string | undefined {
    return location && typeof location.name === 'string'
      ? location.name
      : undefined;
  }

  private calculateUtilizationMetrics(assets: Asset[]): UtilizationMetrics {
    const totalAssets = assets.length;
    const utilizedAssets = assets.filter((a) => a.assignedToId != null).length;
    const utilizationRate = totalAssets > 0 ? utilizedAssets / totalAssets : 0;
    const inactiveAssets = assets.filter(
      (a) => this.getDaysSinceUpdate(a) > 30,
    ).length;
    const avgInactiveDays =
      assets.reduce((s, a) => s + this.getDaysSinceUpdate(a), 0) / totalAssets;

    return {
      totalAssets,
      utilizedAssets,
      utilizationRate,
      inactiveAssets,
      inactiveDuration: Math.round(avgInactiveDays),
      underutilizedAssets: assets
        .filter((a) => !a.assignedToId && this.isHighValueAsset(a))
        .map((a) => a.name),
    };
  }

  private getDaysSinceUpdate(asset: Asset): number {
    const updated = new Date(asset.updatedAt ?? asset.createdAt).getTime();
    return Math.ceil(Math.abs(Date.now() - updated) / 86_400_000);
  }

  private isHighValueAsset(asset: Asset): boolean {
    const v =
      typeof asset.currentValue === 'string'
        ? parseFloat(asset.currentValue)
        : Number(asset.currentValue) || 0;
    return v > 10_000;
  }

  private toMetricsPayload(data: UtilizationAnalysisData): UtilMetricsPayload {
    const payload: UtilMetricsPayload = { type: data.type };
    if (data.utilizationRate !== undefined)
      payload['utilizationRate'] = data.utilizationRate;
    if (data.totalAssets !== undefined)
      payload['totalAssets'] = data.totalAssets;
    if (data.utilizedAssets !== undefined)
      payload['utilizedAssets'] = data.utilizedAssets;
    if (data.inactiveAssets !== undefined)
      payload['inactiveAssets'] = data.inactiveAssets;
    if (data.count !== undefined) payload['count'] = data.count;
    if (data.assets !== undefined) payload['assets'] = data.assets;
    if (data.assetName !== undefined) payload['assetName'] = data.assetName;
    if (data.assetTagId !== undefined) payload['assetTagId'] = data.assetTagId;
    if (data.location !== undefined) payload['location'] = data.location;
    if (data.daysSinceUpdate !== undefined)
      payload['daysSinceUpdate'] = data.daysSinceUpdate;
    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: UtilizationAnalysisData,
  ): Promise<AgentAnalysisResult> {
    try {
      const prompt = PromptBuilder.buildAgentPrompt({
        agentType: 'Utilization Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.utilization,
      });

      const completion = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        max_tokens: 300,
        temperature: 0.3,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content: 'Analyze and provide 3 lines: issue, action, impact.',
          },
        ],
      });

      const aiResponse = completion.choices[0]?.message?.content ?? '';

      return {
        severity: this.determineSeverity(data),
        message: this.generateMessage(data),
        aiAnalysis: aiResponse,
        actionRequired: this.extractAction(aiResponse),
        metadata: {
          metricValue: data.utilizationRate ?? data.count,
          threshold: DEFAULT_THRESHOLDS.utilization.minUtilizationRate,
          trend: 'underutilized',
          estimatedImpact: this.estimateImpact(data),
        },
      };
    } catch (error) {
      this.logger.error(
        `Util AI error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
  }

  private determineSeverity(data: UtilizationAnalysisData): AlertSeverity {
    if (
      (data.type === 'low_utilization' ||
        data.type === 'org_low_utilization') &&
      data.utilizationRate !== undefined
    ) {
      if (data.utilizationRate < 0.4) return AlertSeverity.HIGH;
      if (data.utilizationRate < 0.5) return AlertSeverity.MEDIUM;
      return AlertSeverity.LOW;
    }
    if (data.type === 'inactive_assets' && data.count !== undefined) {
      if (data.count > 20) return AlertSeverity.HIGH;
      if (data.count > 10) return AlertSeverity.MEDIUM;
      return AlertSeverity.LOW;
    }
    return AlertSeverity.MEDIUM;
  }

  private generateMessage(data: UtilizationAnalysisData): string {
    const minRate = Math.round(
      DEFAULT_THRESHOLDS.utilization.minUtilizationRate * 100,
    );
    if (data.type === 'low_utilization' && data.utilizationRate !== undefined) {
      return `Utilization at ${Math.round(data.utilizationRate * 100)}% (${data.utilizedAssets ?? 0}/${data.totalAssets ?? 0}) — below ${minRate}% target`;
    }
    if (
      data.type === 'org_low_utilization' &&
      data.utilizationRate !== undefined
    ) {
      return `Org-wide utilization at ${Math.round(data.utilizationRate * 100)}% — below target across multiple sites`;
    }
    if (data.type === 'inactive_assets' && data.count !== undefined) {
      return `${data.count} assets inactive for ${DEFAULT_THRESHOLDS.utilization.maxInactiveDays}+ days`;
    }
    if (data.type === 'asset_underutilized') {
      return `${data.assetName ?? 'Asset'} (${data.assetTagId ?? 'N/A'}) at ${data.location ?? 'unknown'} inactive ${data.daysSinceUpdate ?? 0} days`;
    }
    return 'Utilization alert';
  }

  private extractAction(aiResponse: string): string {
    const m = aiResponse.match(/suggest(?:ion)?:?\s*([^.\n]+)/i);
    if (m?.[1]) return m[1].trim();
    return aiResponse.split(/[.\n]/)[0].substring(0, 200);
  }

  private estimateImpact(data: UtilizationAnalysisData): string {
    if (
      (data.type === 'low_utilization' ||
        data.type === 'org_low_utilization') &&
      (data.utilizationRate ?? 1) < 0.5
    )
      return 'High - Significant underutilization';
    if (data.type === 'inactive_assets' && (data.count ?? 0) > 15)
      return 'Medium - Multiple idle assets';
    return 'Low - Optimization opportunity';
  }

  private fallbackAnalysis(data: UtilizationAnalysisData): AgentAnalysisResult {
    return {
      severity: this.determineSeverity(data),
      message: this.generateMessage(data),
      aiAnalysis: 'Review asset allocation and consider reassignment.',
      actionRequired:
        'Review usage patterns and optimize allocation within 7 days.',
      metadata: {
        metricValue: data.utilizationRate ?? data.count,
        trend: 'underutilized',
        estimatedImpact: this.estimateImpact(data),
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
    const metadata: AlertMetadata = {
      ...analysis.metadata,
      deduplicationKey: analysis.deduplicationKey,
    };

    const alert = this.alertRepository.create({
      agentType: AgentType.UTILIZATION,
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
      `Util alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
