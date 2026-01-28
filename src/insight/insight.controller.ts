import {
  Controller,
  Get,
  UseGuards,
  Request,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { InsightService } from './insight.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('insights')
export class InsightController {
  constructor(private readonly insightService: InsightService) {}

  /**
   * Get global dashboard for entire organization
   */
  @UseGuards(JwtAuthGuard)
  @Get('dashboard/global/organizations/:organizationId')
  async getGlobalDashboard(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    return this.insightService.getGlobalDashboard(req.user.id, organizationId);
  }

  /**
   * Get site-specific dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('dashboard/site/:siteId')
  async getSiteDashboard(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.insightService.getSiteDashboard(req.user.id, siteId);
  }

  /**
   * Get health status breakdown for a site
   */
  @UseGuards(JwtAuthGuard)
  @Get('health-status/site/:siteId')
  async getHealthStatusBreakdown(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.insightService.getHealthStatusBreakdown(req.user.id, siteId);
  }

  /**
   * Get asset state breakdown (lifecycle) for a site
   */
  @UseGuards(JwtAuthGuard)
  @Get('asset-state/site/:siteId')
  async getAssetStateBreakdown(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.insightService.getAssetStateBreakdown(req.user.id, siteId);
  }

  /**
   * Get total assets trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/total-assets/site/:siteId')
  async getTotalAssetsTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getTotalAssetsTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }

  /**
   * Get good health assets trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/good-health/site/:siteId')
  async getGoodHealthTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGoodHealthTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }

  /**
   * Get needing repair assets trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/needing-repair/site/:siteId')
  async getNeedingRepairTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getNeedingRepairTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }

  /**
   * Get lost/missing assets trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/lost-missing/site/:siteId')
  async getLostMissingTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getLostMissingTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }

  /**
   * Get compliance rate trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/compliance/site/:siteId')
  async getComplianceTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getComplianceTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }

  /**
   * Get asset utilization trend
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/asset-utilization/site/:siteId')
  async getAssetUtilizationTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getAssetUtilizationTrend(
      req.user.id,
      siteId,
      days || 30,
    );
  }
}
