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
  UtilizationMetrics,
  AlertMetadata,
  DEFAULT_THRESHOLDS,
  AgentAnalysisResult,
} from '../types/agent.types';
import { Location as AssetLocation } from '../../global-attributes/entities/location.entity';
import { OpenAIService } from '../../shared/services/openai.service';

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

type UtilMetricsPayload = Record<
  string,
  | string
  | number
  | Array<{ name: string; location?: string; daysSinceUpdate: number }>
>;

@Injectable()
export class UtilizationAgentService {
  private readonly logger = new Logger(UtilizationAgentService.name);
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
    this.MAX_AI_CALLS_PER_RUN = this.configService.get<number>(
      'AGENT_MAX_AI_CALLS_PER_RUN',
      10,
    );
    this.USE_AI_FOR_ALERTS = this.configService.get<boolean>(
      'AGENT_USE_AI_ANALYSIS',
      false,
    );
    this.logger.log(
      `Utilization Agent initialized - AI: ${this.USE_AI_FOR_ALERTS ? 'ON' : 'OFF'}, Max calls: ${this.MAX_AI_CALLS_PER_RUN}`,
    );
  }

  @Cron('0 0 * * *')
  async runScheduledCheck(): Promise<void> {
    this.aiCallCount = 0;

    try {
      const sites = await this.siteRepository.find({
        select: { id: true },
        take: 100,
      });
      const results = await Promise.allSettled(
        sites.map((s) => this.analyzeSiteUtilization(s.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Utilization agent: ${sites.length - failed} ok, ${failed} failed, ${this.aiCallCount} AI calls used`,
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
        select: { id: true, name: true },
      });
      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        select: {
          id: true,
          name: true,
          assetTagId: true,
          assignedToId: true,
          currentValue: true,
          updatedAt: true,
          createdAt: true,
        },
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

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'low_utilization',
              utilizationRate: metrics.utilizationRate,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'low_utilization',
                utilizationRate: metrics.utilizationRate,
                totalAssets: metrics.totalAssets,
                utilizedAssets: metrics.utilizedAssets,
                inactiveAssets: metrics.inactiveAssets,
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

      const longInactive = assets.filter(
        (a) =>
          this.getDaysSinceUpdate(a) >
          DEFAULT_THRESHOLDS.utilization.maxInactiveDays,
      );

      if (longInactive.length > 5) {
        const dedupeKey = this.buildDedupeKey('inactive_assets', siteId, {
          bucket: Math.floor(longInactive.length / 5),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'inactive_assets',
              count: longInactive.length,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'inactive_assets',
                count: longInactive.length,
                assets: longInactive.slice(0, 5).map((a) => ({
                  name: a.name,
                  location: this.extractLocationName(a.location),
                  daysSinceUpdate: this.getDaysSinceUpdate(a),
                })),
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

      const underutilized = assets.filter(
        (a) => !a.assignedToId && this.isHighValueAsset(a),
      );

      for (const asset of underutilized.slice(0, 3)) {
        const dedupeKey = this.buildDedupeKey('asset_underutilized', siteId, {
          assetId: asset.id,
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'asset_underutilized',
                assetName: asset.name,
                assetTagId: asset.assetTagId ?? undefined,
                location: this.extractLocationName(asset.location),
                daysSinceUpdate: this.getDaysSinceUpdate(asset),
              },
              AlertSeverity.MEDIUM,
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
        sites.map((s) => this.analyzeSiteUtilization(s.id)),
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
          assignedToId: true,
          currentValue: true,
          updatedAt: true,
          createdAt: true,
        },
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

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const orgMetrics = this.calculateUtilizationMetrics(assets);
            const siteSummaries = underutilizedSites.map(
              ([sid, { siteName, rate }]) => ({
                siteId: sid,
                siteName,
                value: Math.round(rate * 100),
              }),
            );

            const severity = this.determineSeverity({
              type: 'org_low_utilization',
              utilizationRate: orgMetrics.utilizationRate,
            });

            const analysis = await this.analyzeWithAI(
              organization.name,
              {
                type: 'org_low_utilization',
                utilizationRate: orgMetrics.utilizationRate,
                totalAssets: orgMetrics.totalAssets,
                utilizedAssets: orgMetrics.utilizedAssets,
                inactiveAssets: orgMetrics.inactiveAssets,
              },
              severity,
            );
            analysis.deduplicationKey = dedupeKey;
            analysis.metadata = {
              ...analysis.metadata,
              totalSites: sites.length,
              affectedSites: underutilizedSites.length,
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

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    // Include today's date — same alert type can recur daily
    // but duplicate runs within the same day are blocked.
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
    const raw = JSON.stringify({ alertType, scopeId, today, ...extras });
    return `dedupe:util:${createHash('md5').update(raw).digest('hex')}`;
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
      .where('alert.agentType = :type', { type: AgentType.UTILIZATION })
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
      totalAssets > 0
        ? assets.reduce((s, a) => s + this.getDaysSinceUpdate(a), 0) /
          totalAssets
        : 0;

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
      payload.utilizationRate = data.utilizationRate;
    if (data.totalAssets !== undefined) payload.totalAssets = data.totalAssets;
    if (data.utilizedAssets !== undefined)
      payload.utilizedAssets = data.utilizedAssets;
    if (data.inactiveAssets !== undefined)
      payload.inactiveAssets = data.inactiveAssets;
    if (data.count !== undefined) payload.count = data.count;
    if (data.assets !== undefined) payload.assets = data.assets;
    if (data.assetName !== undefined) payload.assetName = data.assetName;
    if (data.assetTagId !== undefined) payload.assetTagId = data.assetTagId;
    if (data.location !== undefined) payload.location = data.location;
    if (data.daysSinceUpdate !== undefined)
      payload.daysSinceUpdate = data.daysSinceUpdate;

    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: UtilizationAnalysisData,
    severity: AlertSeverity,
  ): Promise<AgentAnalysisResult> {
    if (severity === AlertSeverity.LOW) {
      this.logger.debug('Low severity - using fallback');
      return this.fallbackAnalysis(data);
    }

    if (!this.USE_AI_FOR_ALERTS) {
      this.logger.debug('AI disabled - using fallback');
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
        agentType: 'Utilization Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.utilization,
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
          metricValue: data.utilizationRate ?? data.count ?? 0,
          threshold: DEFAULT_THRESHOLDS.utilization.minUtilizationRate,
          trend: 'declining',
          estimatedImpact: this.estimateImpact(data),
          tasks: this.generateUtilizationTasks(data),
        },
      };

      await this.cacheService.set(cacheKey, result, this.AI_CACHE_TTL);
      return result;
    } catch (error) {
      this.logger.error(
        `Util AI error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
  }

  private buildAICacheKey(data: UtilizationAnalysisData): string {
    const rateBucket = data.utilizationRate
      ? Math.floor(data.utilizationRate * 10)
      : 0;
    const countBucket = data.count ? Math.floor(data.count / 5) : 0;
    return `ai:util:${data.type}:r${rateBucket}:c${countBucket}`;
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
    const actionMatch = aiResponse.match(/2\)\s*(.+?)(?=3\)|$)/is);
    if (actionMatch?.[1]) return actionMatch[1].trim();

    const suggestionMatch = aiResponse.match(
      /suggest(?:ion)?:?\s*(.+?)(?=3\)|impact|$)/is,
    );
    if (suggestionMatch?.[1]) return suggestionMatch[1].trim();

    const keywordMatch = aiResponse.match(/action:?\s*(.+?)(?=3\)|impact|$)/is);
    if (keywordMatch?.[1]) return keywordMatch[1].trim();

    return aiResponse.substring(0, 300).trim();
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
    const severity = this.determineSeverity(data);
    const actionMessages: Record<AlertSeverity, string> = {
      [AlertSeverity.HIGH]:
        'Review asset allocation immediately. Identify reassignment opportunities within 48 hours.',
      [AlertSeverity.MEDIUM]:
        'Analyze usage patterns within 1 week. Optimize allocation and identify surplus assets.',
      [AlertSeverity.LOW]:
        'Monitor utilization trends. Review during next quarterly asset assessment.',
      [AlertSeverity.CRITICAL]:
        'Critical review required immediately. Freeze new asset purchases and reassess allocation.',
    };

    return {
      severity,
      message: this.generateMessage(data),
      aiAnalysis: `Rule-based assessment: ${this.generateMessage(data)}. Review asset allocation for optimization.`,
      actionRequired: actionMessages[severity],
      metadata: {
        metricValue: data.utilizationRate ?? data.count ?? 0,
        trend: 'declining',
        estimatedImpact: this.estimateImpact(data),
        tasks: this.generateUtilizationTasks(data),
      },
    };
  }

  private generateUtilizationTasks(data: UtilizationAnalysisData): Array<{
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

    if (
      data.type === 'low_utilization' ||
      data.type === 'org_low_utilization'
    ) {
      tasks.push({
        id: `util-task-${Date.now()}-1`,
        title: 'Review asset allocation',
        info: `${Math.round((data.utilizationRate ?? 0) * 100)}% utilization rate`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'inactive_assets') {
      tasks.push({
        id: `util-task-${Date.now()}-2`,
        title: 'Decommission or reassign assets',
        info: `${data.count ?? 0} inactive assets identified`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'asset_underutilized') {
      tasks.push({
        id: `util-task-${Date.now()}-3`,
        title: `Assign ${data.assetName || 'asset'} to user`,
        info: `High-value asset at ${data.location || 'unknown location'}`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    if (tasks.length === 0) {
      tasks.push({
        id: `util-task-${Date.now()}-general`,
        title: 'General utilization review',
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
      `Util alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
