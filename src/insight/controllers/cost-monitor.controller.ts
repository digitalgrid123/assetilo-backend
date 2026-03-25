import { Controller, Get, Post, UseGuards } from '@nestjs/common';

import { CostMonitorService } from '../services/cost-monitor.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('insights/cost-monitor')
@UseGuards(JwtAuthGuard)
export class CostMonitorController {
  constructor(private readonly costMonitorService: CostMonitorService) {}

  @Get('status')
  async getBudgetStatus() {
    const [budgetStatus, todayUsage, monthlyUsage] = await Promise.all([
      this.costMonitorService.getBudgetStatus(),
      this.costMonitorService.getTodayUsage(),
      this.costMonitorService.getMonthlyUsage(),
    ]);

    return {
      budget: budgetStatus,
      today: {
        tokens: todayUsage.totalTokens,
        calls: todayUsage.totalCalls,
        cost: parseFloat(todayUsage.estimatedCost.toFixed(2)),
      },
      month: {
        tokens: monthlyUsage.totalTokens,
        calls: monthlyUsage.totalCalls,
        cost: parseFloat(monthlyUsage.estimatedCost.toFixed(2)),
      },
    };
  }

  @Get('breakdown')
  async getUsageBreakdown(): Promise<{
    period: string;
    data: Array<{ tokens: number; calls: number; cost: number }>;
    summary: {
      totalTokens: number;
      totalCalls: number;
      totalCost: number;
      avgDailyCost: number;
    };
  }> {
    const breakdown = await this.costMonitorService.getUsageBreakdown();

    return {
      period: '30 days',
      data: breakdown,
      summary: {
        totalTokens: breakdown.reduce((sum, d) => sum + d.tokens, 0),
        totalCalls: breakdown.reduce((sum, d) => sum + d.calls, 0),
        totalCost: parseFloat(
          breakdown.reduce((sum, d) => sum + d.cost, 0).toFixed(2),
        ),
        avgDailyCost: parseFloat(
          (breakdown.reduce((sum, d) => sum + d.cost, 0) / 30).toFixed(2),
        ),
      },
    };
  }

  @Post('reset-daily')
  async resetDailyUsage() {
    await this.costMonitorService.resetDailyUsage();
    return { message: 'Daily usage reset successfully' };
  }
}
