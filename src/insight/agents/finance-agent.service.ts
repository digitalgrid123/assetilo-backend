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
  FinanceMetrics,
  AlertMetadata,
  DEFAULT_THRESHOLDS,
  AgentAnalysisResult,
} from '../types/agent.types';
import { OpenAIService } from '../../shared/services/openai.service';

interface FinanceAnalysisData {
  type: string;
  trend?: string;
  variance?: number;
  totalCost?: number;
  costPerAsset?: number;
  unexpectedCosts?: number;
  budgetVariance?: number;
  totalMaintenanceCost?: number;
}

/** Plain serialisable payload for the prompt builder — no `as any` needed */
type FinanceMetricsPayload = Record<string, string | number | undefined>;

@Injectable()
export class FinanceAgentService {
  private readonly logger = new Logger(FinanceAgentService.name);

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
    this.logger.log('Finance Agent initialized');
  }

  @Cron('*/15 * * * *')
  async runScheduledCheck(): Promise<void> {
    try {
      const sites = await this.siteRepository.find({
        select: ['id'],
        take: 100,
      });
      const results = await Promise.allSettled(
        sites.map((s) => this.analyzeSiteFinances(s.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Finance agent: ${sites.length - failed} ok, ${failed} failed`,
      );
    } catch (error) {
      this.logger.error(
        `Finance cron error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
    }
  }

  async analyzeSiteFinances(siteId: number): Promise<AgentAlert[]> {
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
          'purchaseCost',
          'currentValue',
          'createdAt',
        ],
      });

      if (assets.length === 0) return [];

      const metrics = this.calculateFinanceMetrics(assets);
      const alerts: AgentAlert[] = [];

      if (
        Math.abs(metrics.budgetVariance) >
        DEFAULT_THRESHOLDS.finance.maxBudgetVariance
      ) {
        const dedupeKey = this.buildDedupeKey('budget_variance', siteId, {
          bucket: Math.floor(Math.abs(metrics.budgetVariance) * 10),
        });
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'budget_variance',
            variance: metrics.budgetVariance,
            totalCost: metrics.totalMaintenanceCost,
            costPerAsset: metrics.costPerAsset,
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

      if (metrics.costTrend === 'increasing') {
        const dedupeKey = this.buildDedupeKey('cost_increase', siteId, {
          bucket: Math.floor((metrics.unexpectedCosts ?? 0) / 10_000),
        });
        if (!(await this.alertExists(dedupeKey))) {
          const analysis = await this.analyzeWithAI(site.name, {
            type: 'cost_increase',
            trend: metrics.costTrend,
            totalCost: metrics.totalMaintenanceCost,
            unexpectedCosts: metrics.unexpectedCosts,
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

      await this.cacheService.set(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.FINANCE, siteId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Finance site ${siteId}: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return [];
    }
  }

  async analyzeOrganizationFinances(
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
        sites.map((s) => this.analyzeSiteFinances(s.id)),
      );
      siteResults.forEach((r) => {
        if (r.status === 'fulfilled') alerts.push(...r.value);
      });

      const siteIds = sites.map((s) => s.id);
      const assets = await this.assetRepository.find({
        where: { siteId: In(siteIds), isActive: true },
        select: ['id', 'siteId', 'purchaseCost', 'currentValue', 'createdAt'],
      });

      if (assets.length === 0) return alerts;

      const siteCostMap = new Map<
        number,
        { siteName: string; variance: number }
      >();
      for (const site of sites) {
        const siteAssets = assets.filter((a) => a.siteId === site.id);
        if (siteAssets.length > 0) {
          const m = this.calculateFinanceMetrics(siteAssets);
          siteCostMap.set(site.id, {
            siteName: site.name,
            variance: m.budgetVariance,
          });
        }
      }

      const overBudgetSites = Array.from(siteCostMap.entries()).filter(
        ([, { variance }]) =>
          Math.abs(variance) > DEFAULT_THRESHOLDS.finance.maxBudgetVariance,
      );

      if (overBudgetSites.length > 1) {
        const dedupeKey = this.buildDedupeKey(
          'org_budget_variance',
          organizationId,
          { bucket: Math.floor(overBudgetSites.length / 2) },
        );

        if (!(await this.alertExists(dedupeKey))) {
          const orgMetrics = this.calculateFinanceMetrics(assets);
          const siteSummaries = overBudgetSites.map(
            ([sid, { siteName, variance }]) => ({
              siteId: sid,
              siteName,
              value: Math.round(variance * 100),
            }),
          );

          const analysis = await this.analyzeWithAI(organization.name, {
            type: 'org_budget_variance',
            variance: orgMetrics.budgetVariance,
            totalCost: orgMetrics.totalMaintenanceCost,
            costPerAsset: orgMetrics.costPerAsset,
          });
          analysis.deduplicationKey = dedupeKey;
          analysis.metadata = {
            ...analysis.metadata,
            totalSites: sites.length,
            affectedSites: overBudgetSites.length,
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
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.FINANCE, organizationId),
        new Date().toISOString(),
        3600,
      );

      return alerts;
    } catch (error) {
      this.logger.error(
        `Finance org ${organizationId}: ${error instanceof Error ? error.message : 'Unknown'}`,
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
    return `dedupe:finance:${createHash('md5').update(raw).digest('hex')}`;
  }

  private async alertExists(dedupeKey: string): Promise<boolean> {
    const cached = await this.cacheService.get<boolean>(dedupeKey);
    if (cached) return true;

    const count = await this.alertRepository
      .createQueryBuilder('alert')
      .where('alert.agentType = :type', { type: AgentType.FINANCE })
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

  private calculateFinanceMetrics(assets: Asset[]): FinanceMetrics {
    const totalPurchaseCost = assets.reduce(
      (sum, a) =>
        sum +
        (typeof a.purchaseCost === 'string'
          ? parseFloat(a.purchaseCost)
          : Number(a.purchaseCost) || 0),
      0,
    );

    const totalCurrentValue = assets.reduce(
      (sum, a) =>
        sum +
        (typeof a.currentValue === 'string'
          ? parseFloat(a.currentValue)
          : Number(a.currentValue) || 0),
      0,
    );

    const depreciation = totalPurchaseCost - totalCurrentValue;
    const estimatedMaintenanceCost = depreciation * 0.1;
    const budget = totalPurchaseCost * 0.15;
    const budgetVariance =
      budget > 0 ? (estimatedMaintenanceCost - budget) / budget : 0;
    const costPerAsset =
      assets.length > 0 ? estimatedMaintenanceCost / assets.length : 0;
    const costTrend: 'increasing' | 'decreasing' | 'stable' =
      budgetVariance > 0.1 ? 'increasing' : 'stable';

    return {
      totalMaintenanceCost: estimatedMaintenanceCost,
      budgetVariance,
      costPerAsset,
      unexpectedCosts:
        budgetVariance > 0 ? estimatedMaintenanceCost - budget : 0,
      costTrend,
    };
  }

  /**
   * Convert FinanceAnalysisData into a typed serialisable payload.
   * Replaces `data as any` when calling PromptBuilder.
   */
  private toMetricsPayload(data: FinanceAnalysisData): FinanceMetricsPayload {
    const payload: FinanceMetricsPayload = { type: data.type };
    if (data.trend !== undefined) payload['trend'] = data.trend;
    if (data.variance !== undefined) payload['variance'] = data.variance;
    if (data.totalCost !== undefined) payload['totalCost'] = data.totalCost;
    if (data.costPerAsset !== undefined)
      payload['costPerAsset'] = data.costPerAsset;
    if (data.unexpectedCosts !== undefined)
      payload['unexpectedCosts'] = data.unexpectedCosts;
    if (data.budgetVariance !== undefined)
      payload['budgetVariance'] = data.budgetVariance;
    if (data.totalMaintenanceCost !== undefined)
      payload['totalMaintenanceCost'] = data.totalMaintenanceCost;
    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: FinanceAnalysisData,
  ): Promise<AgentAnalysisResult> {
    try {
      const prompt = PromptBuilder.buildAgentPrompt({
        agentType: 'Finance & Cost Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.finance,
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
            content: 'Analyze and provide 3 lines: issue, action, impact.',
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
          metricValue: data.variance ?? data.totalCost,
          threshold: DEFAULT_THRESHOLDS.finance.maxBudgetVariance,
          trend: data.trend ?? 'increasing',
          estimatedImpact: this.estimateImpact(data),
        },
      };
    } catch (error) {
      this.logger.error(
        `Finance AI error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
  }

  private determineSeverity(data: FinanceAnalysisData): AlertSeverity {
    const variance = Math.abs(
      Number(data.budgetVariance ?? data.variance ?? 0),
    );
    if (
      data.type === 'budget_variance' ||
      data.type === 'org_budget_variance'
    ) {
      if (variance > 0.3) return AlertSeverity.CRITICAL;
      if (variance > 0.2) return AlertSeverity.HIGH;
      return AlertSeverity.MEDIUM;
    }
    if (data.type === 'cost_increase') {
      const uc = Number(data.unexpectedCosts ?? 0);
      if (uc > 50_000) return AlertSeverity.HIGH;
      if (uc > 20_000) return AlertSeverity.MEDIUM;
      return AlertSeverity.LOW;
    }
    return AlertSeverity.MEDIUM;
  }

  private generateMessage(data: FinanceAnalysisData): string {
    const variance = Number(data.budgetVariance ?? data.variance ?? 0);
    const totalCost = Number(data.totalMaintenanceCost ?? data.totalCost ?? 0);
    if (data.type === 'budget_variance') {
      return `Maintenance costs ${Math.round(Math.abs(variance) * 100)}% ${variance > 0 ? 'over' : 'under'} budget ($${totalCost.toFixed(0)})`;
    }
    if (data.type === 'org_budget_variance') {
      return `Org-wide costs ${Math.round(Math.abs(variance) * 100)}% ${variance > 0 ? 'over' : 'under'} budget across multiple sites`;
    }
    if (data.type === 'cost_increase') {
      return `Costs trending up — $${Number(data.unexpectedCosts ?? 0).toFixed(0)} in unexpected costs`;
    }
    return 'Finance alert';
  }

  private extractAction(aiResponse: string): string {
    const m = aiResponse.match(/action:?\s*([^.\n]+)/i);
    if (m?.[1]) return m[1].trim();
    return aiResponse.split(/[.\n]/)[0].substring(0, 200);
  }

  private estimateImpact(data: FinanceAnalysisData): string {
    const cost = Number(data.unexpectedCosts ?? 0);
    if (cost > 50_000) return 'High - Significant budget impact';
    if (cost > 20_000) return 'Medium - Notable budget impact';
    return 'Low - Manageable variance';
  }

  private fallbackAnalysis(data: FinanceAnalysisData): AgentAnalysisResult {
    return {
      severity: this.determineSeverity(data),
      message: this.generateMessage(data),
      aiAnalysis: 'Review service contracts and vendor costs.',
      actionRequired:
        'Conduct cost-benefit analysis and review maintenance contracts.',
      metadata: {
        metricValue: Number(
          data.budgetVariance ?? data.totalMaintenanceCost ?? 0,
        ),
        trend: 'increasing',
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
      agentType: AgentType.FINANCE,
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
      `Finance alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
