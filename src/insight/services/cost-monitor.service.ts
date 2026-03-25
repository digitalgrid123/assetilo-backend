import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheService } from '../../cache/cache.service';

interface TokenUsageStats {
  totalTokens: number;
  totalCalls: number;
  estimatedCost: number;
  lastReset: Date;
}

interface DailyUsage {
  date: string;
  tokens: number;
  calls: number;
  cost: number;
}

@Injectable()
export class CostMonitorService {
  private readonly logger = new Logger(CostMonitorService.name);

  private readonly PRICE_PER_1M_INPUT_TOKENS = 0.15;
  private readonly PRICE_PER_1M_OUTPUT_TOKENS = 0.6;
  private readonly AVG_INPUT_OUTPUT_RATIO = 0.6;

  // Budget limits (configurable via env)
  private readonly DAILY_TOKEN_LIMIT: number;
  private readonly DAILY_COST_LIMIT: number;
  private readonly MONTHLY_COST_LIMIT: number;

  constructor(
    private cacheService: CacheService,
    private configService: ConfigService,
  ) {
    this.DAILY_TOKEN_LIMIT = this.configService.get<number>(
      'AGENT_DAILY_TOKEN_LIMIT',
      1_000_000, // 1M tokens/day default
    );
    this.DAILY_COST_LIMIT = this.configService.get<number>(
      'AGENT_DAILY_COST_LIMIT',
      5.0, // $5/day default
    );
    this.MONTHLY_COST_LIMIT = this.configService.get<number>(
      'AGENT_MONTHLY_COST_LIMIT',
      100.0, // $100/month default
    );
  }

  async trackUsage(tokens: number): Promise<boolean> {
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = `cost:usage:${today}`;

    // Get current usage
    const currentUsage = await this.cacheService.get<TokenUsageStats>(cacheKey);

    const stats: TokenUsageStats = currentUsage || {
      totalTokens: 0,
      totalCalls: 0,
      estimatedCost: 0,
      lastReset: new Date(),
    };

    stats.totalTokens += tokens;
    stats.totalCalls += 1;
    stats.estimatedCost = this.calculateCost(stats.totalTokens);

    // Save updated stats (expire at end of day)
    const secondsUntilMidnight = this.getSecondsUntilMidnight();
    await this.cacheService.set(cacheKey, stats, secondsUntilMidnight);

    // Check daily limits
    if (stats.totalTokens > this.DAILY_TOKEN_LIMIT) {
      this.logger.warn(
        `Daily token limit exceeded: ${stats.totalTokens}/${this.DAILY_TOKEN_LIMIT}`,
      );
      return false;
    }

    if (stats.estimatedCost > this.DAILY_COST_LIMIT) {
      this.logger.warn(
        `Daily cost limit exceeded: $${stats.estimatedCost.toFixed(2)}/$${this.DAILY_COST_LIMIT}`,
      );
      return false;
    }

    // Check monthly limit
    const monthlyUsage = await this.getMonthlyUsage();
    if (monthlyUsage.estimatedCost > this.MONTHLY_COST_LIMIT) {
      this.logger.warn(
        `Monthly cost limit exceeded: $${monthlyUsage.estimatedCost.toFixed(2)}/$${this.MONTHLY_COST_LIMIT}`,
      );
      return false;
    }

    // Log warning at 80% threshold
    if (stats.estimatedCost > this.DAILY_COST_LIMIT * 0.8) {
      this.logger.warn(
        `Daily cost at 80%: $${stats.estimatedCost.toFixed(2)}/$${this.DAILY_COST_LIMIT}`,
      );
    }

    return true;
  }

  async getTodayUsage(): Promise<TokenUsageStats> {
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = `cost:usage:${today}`;

    const stats = await this.cacheService.get<TokenUsageStats>(cacheKey);
    return (
      stats || {
        totalTokens: 0,
        totalCalls: 0,
        estimatedCost: 0,
        lastReset: new Date(),
      }
    );
  }

  async getMonthlyUsage(): Promise<TokenUsageStats> {
    const dailyStats: DailyUsage[] = [];
    const now = new Date();

    // Collect last 30 days
    for (let i = 0; i < 30; i++) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const cacheKey = `cost:usage:${dateStr}`;

      const dayStats = await this.cacheService.get<TokenUsageStats>(cacheKey);
      if (dayStats) {
        dailyStats.push({
          date: dateStr,
          tokens: dayStats.totalTokens,
          calls: dayStats.totalCalls,
          cost: dayStats.estimatedCost,
        });
      }
    }

    const totalTokens = dailyStats.reduce((sum, d) => sum + d.tokens, 0);
    const totalCalls = dailyStats.reduce((sum, d) => sum + d.calls, 0);
    const estimatedCost = this.calculateCost(totalTokens);

    return {
      totalTokens,
      totalCalls,
      estimatedCost,
      lastReset: new Date(now.getFullYear(), now.getMonth(), 1),
    };
  }

  async getUsageBreakdown(): Promise<DailyUsage[]> {
    const breakdown: DailyUsage[] = [];
    const now = new Date();

    for (let i = 29; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const cacheKey = `cost:usage:${dateStr}`;

      const dayStats = await this.cacheService.get<TokenUsageStats>(cacheKey);
      breakdown.push({
        date: dateStr,
        tokens: dayStats?.totalTokens || 0,
        calls: dayStats?.totalCalls || 0,
        cost: dayStats?.estimatedCost || 0,
      });
    }

    return breakdown;
  }

  async canMakeAICall(): Promise<boolean> {
    const todayUsage = await this.getTodayUsage();

    if (todayUsage.estimatedCost >= this.DAILY_COST_LIMIT) {
      return false;
    }

    const monthlyUsage = await this.getMonthlyUsage();
    if (monthlyUsage.estimatedCost >= this.MONTHLY_COST_LIMIT) {
      return false;
    }

    return true;
  }

  async getBudgetStatus(): Promise<{
    daily: { used: number; limit: number; percentage: number };
    monthly: { used: number; limit: number; percentage: number };
  }> {
    const todayUsage = await this.getTodayUsage();
    const monthlyUsage = await this.getMonthlyUsage();

    return {
      daily: {
        used: todayUsage.estimatedCost,
        limit: this.DAILY_COST_LIMIT,
        percentage: (todayUsage.estimatedCost / this.DAILY_COST_LIMIT) * 100,
      },
      monthly: {
        used: monthlyUsage.estimatedCost,
        limit: this.MONTHLY_COST_LIMIT,
        percentage:
          (monthlyUsage.estimatedCost / this.MONTHLY_COST_LIMIT) * 100,
      },
    };
  }

  private calculateCost(totalTokens: number): number {
    const inputTokens = totalTokens * this.AVG_INPUT_OUTPUT_RATIO;
    const outputTokens = totalTokens * (1 - this.AVG_INPUT_OUTPUT_RATIO);

    const inputCost =
      (inputTokens / 1_000_000) * this.PRICE_PER_1M_INPUT_TOKENS;
    const outputCost =
      (outputTokens / 1_000_000) * this.PRICE_PER_1M_OUTPUT_TOKENS;

    return inputCost + outputCost;
  }

  private getSecondsUntilMidnight(): number {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return Math.floor((midnight.getTime() - now.getTime()) / 1000);
  }

  async resetDailyUsage(): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = `cost:usage:${today}`;
    await this.cacheService.del(cacheKey);
    this.logger.log('Daily usage reset');
  }
}
