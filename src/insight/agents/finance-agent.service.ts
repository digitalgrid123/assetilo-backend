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

type FinanceMetricsPayload = Record<string, string | number>;

@Injectable()
export class FinanceAgentService {
  private readonly logger = new Logger(FinanceAgentService.name);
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
      'AGENT_FINANCE_CHECK_ENABLED',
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
      `Finance Agent initialized - Enabled: ${this.enabled}, AI: ${this.USE_AI_FOR_ALERTS ? 'ON' : 'OFF'}, Max calls: ${this.MAX_AI_CALLS_PER_RUN}`,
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
        sites.map((s) => this.analyzeSiteFinances(s.id)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Finance agent: ${sites.length - failed} ok, ${failed} failed, ${this.aiCallCount} AI calls used`,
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
        select: { id: true, name: true },
      });
      if (!site) return [];

      const assets = await this.assetRepository.find({
        where: { siteId, isActive: true },
        select: {
          id: true,
          name: true,
          assetTagId: true,
          purchaseCost: true,
          currentValue: true,
          createdAt: true,
        },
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

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'budget_variance',
              variance: metrics.budgetVariance,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'budget_variance',
                variance: metrics.budgetVariance,
                totalCost: metrics.totalMaintenanceCost,
                costPerAsset: metrics.costPerAsset,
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

      if (metrics.costTrend === 'increasing') {
        const dedupeKey = this.buildDedupeKey('cost_increase', siteId, {
          bucket: Math.floor((metrics.unexpectedCosts ?? 0) / 10_000),
        });

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const severity = this.determineSeverity({
              type: 'cost_increase',
              unexpectedCosts: metrics.unexpectedCosts,
            });

            const analysis = await this.analyzeWithAI(
              site.name,
              {
                type: 'cost_increase',
                trend: metrics.costTrend,
                totalCost: metrics.totalMaintenanceCost,
                unexpectedCosts: metrics.unexpectedCosts,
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
        sites.map((s) => this.analyzeSiteFinances(s.id)),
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
          purchaseCost: true,
          currentValue: true,
          createdAt: true,
        },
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

        const alertCreated = await this.tryCreateAlertWithLock(
          dedupeKey,
          async () => {
            const orgMetrics = this.calculateFinanceMetrics(assets);
            const siteSummaries = overBudgetSites.map(
              ([sid, { siteName, variance }]) => ({
                siteId: sid,
                siteName,
                value: Math.round(variance * 100),
              }),
            );

            const severity = this.determineSeverity({
              type: 'org_budget_variance',
              variance: orgMetrics.budgetVariance,
            });

            const analysis = await this.analyzeWithAI(
              organization.name,
              {
                type: 'org_budget_variance',
                variance: orgMetrics.budgetVariance,
                totalCost: orgMetrics.totalMaintenanceCost,
                costPerAsset: orgMetrics.costPerAsset,
              },
              severity,
            );
            analysis.deduplicationKey = dedupeKey;
            analysis.metadata = {
              ...analysis.metadata,
              totalSites: sites.length,
              affectedSites: overBudgetSites.length,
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

  private buildDedupeKey(
    alertType: string,
    scopeId: number,
    extras: Record<string, unknown>,
  ): string {
    // Include today's date — same alert type can recur daily
    // but duplicate runs within the same day are blocked.
    const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"
    const raw = JSON.stringify({ alertType, scopeId, today, ...extras });
    return `dedupe:finance:${createHash('md5').update(raw).digest('hex')}`;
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
      .where('alert.agentType = :type', { type: AgentType.FINANCE })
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

  private toMetricsPayload(data: FinanceAnalysisData): FinanceMetricsPayload {
    const payload: FinanceMetricsPayload = { type: data.type };

    if (data.trend !== undefined) payload.trend = data.trend;
    if (data.variance !== undefined) payload.variance = data.variance;
    if (data.totalCost !== undefined) payload.totalCost = data.totalCost;
    if (data.costPerAsset !== undefined)
      payload.costPerAsset = data.costPerAsset;
    if (data.unexpectedCosts !== undefined)
      payload.unexpectedCosts = data.unexpectedCosts;
    if (data.budgetVariance !== undefined)
      payload.budgetVariance = data.budgetVariance;
    if (data.totalMaintenanceCost !== undefined)
      payload.totalMaintenanceCost = data.totalMaintenanceCost;

    return payload;
  }

  private async analyzeWithAI(
    contextName: string,
    data: FinanceAnalysisData,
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
        agentType: 'Finance & Cost Agent',
        siteName: contextName,
        metrics: this.toMetricsPayload(data),
        threshold: DEFAULT_THRESHOLDS.finance,
      });

      const openai = this.openaiService.getClient();
      const completion = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        max_tokens: 200,
        temperature: 0.3,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content:
              'Analyze briefly: 1) issue 2) action 3) impact. Max 2 sentences each.',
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
          metricValue: data.variance ?? data.totalCost ?? 0,
          threshold: DEFAULT_THRESHOLDS.finance.maxBudgetVariance,
          trend: data.trend ?? 'increasing',
          estimatedImpact: this.estimateImpact(data),
          tasks: this.generateFinanceTasks(data),
        },
      };

      await this.cacheService.set(cacheKey, result, this.AI_CACHE_TTL);
      return result;
    } catch (error) {
      this.logger.error(
        `Finance AI error: ${error instanceof Error ? error.message : 'Unknown'}`,
      );
      return this.fallbackAnalysis(data);
    }
  }

  private buildAICacheKey(data: FinanceAnalysisData): string {
    const varianceBucket = data.variance
      ? Math.floor(Math.abs(data.variance) * 10)
      : 0;
    const costBucket = data.unexpectedCosts
      ? Math.floor(data.unexpectedCosts / 10_000)
      : 0;
    return `ai:finance:${data.type}:v${varianceBucket}:c${costBucket}`;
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
    const actionMatch = aiResponse.match(/2\)\s*(.+?)(?=3\)|$)/is);
    if (actionMatch?.[1]) return actionMatch[1].trim();

    const keywordMatch = aiResponse.match(/action:?\s*(.+?)(?=3\)|impact|$)/is);
    if (keywordMatch?.[1]) return keywordMatch[1].trim();

    return aiResponse.substring(0, 300).trim();
  }

  private estimateImpact(data: FinanceAnalysisData): string {
    const cost = Number(data.unexpectedCosts ?? 0);
    if (cost > 50_000) return 'High - Significant budget impact';
    if (cost > 20_000) return 'Medium - Notable budget impact';
    return 'Low - Manageable variance';
  }

  private fallbackAnalysis(data: FinanceAnalysisData): AgentAnalysisResult {
    const severity = this.determineSeverity(data);
    const actionMessages: Record<AlertSeverity, string> = {
      [AlertSeverity.CRITICAL]:
        'Immediate budget review required. Freeze non-essential spending within 24 hours.',
      [AlertSeverity.HIGH]:
        'Review service contracts and vendor costs within 48 hours. Identify cost reduction opportunities.',
      [AlertSeverity.MEDIUM]:
        'Conduct cost-benefit analysis within 1 week. Review maintenance contracts for optimization.',
      [AlertSeverity.LOW]:
        'Monitor cost trends. Review during next quarterly budget assessment.',
    };

    return {
      severity,
      message: this.generateMessage(data),
      aiAnalysis: `Rule-based assessment: ${this.generateMessage(data)}. Recommend ${severity} priority cost review.`,
      actionRequired: actionMessages[severity],
      metadata: {
        metricValue: Number(
          data.budgetVariance ?? data.totalMaintenanceCost ?? 0,
        ),
        trend: 'increasing',
        estimatedImpact: this.estimateImpact(data),
        tasks: this.generateFinanceTasks(data),
      },
    };
  }

  private generateFinanceTasks(data: FinanceAnalysisData): Array<{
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
      data.type === 'budget_variance' ||
      data.type === 'org_budget_variance'
    ) {
      tasks.push({
        id: `finance-task-${Date.now()}-1`,
        title: 'Review maintenance contracts',
        info: `${Math.round(Math.abs(Number(data.budgetVariance ?? data.variance ?? 0)) * 100)}% variance`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    } else if (data.type === 'cost_increase') {
      tasks.push({
        id: `finance-task-${Date.now()}-2`,
        title: 'Audit unexpected costs',
        info: `$${Number(data.unexpectedCosts ?? 0).toFixed(0)} identified`,
        status: 'pending',
        actionLabel: 'Approve',
      });
    }

    if (tasks.length === 0) {
      tasks.push({
        id: `finance-task-${Date.now()}-general`,
        title: 'General finance review',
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
      `Finance alert [${scope}] ${siteId ? `site ${siteId}` : `org ${organizationId}`}: ${analysis.message}`,
    );
    return saved;
  }
}
