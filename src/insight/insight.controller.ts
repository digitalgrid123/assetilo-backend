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
   * Get total assets trend for site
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
   * Get good health assets trend for site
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
   * Get needing repair assets trend for site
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
   * Get lost/missing assets trend for site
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
   * Get compliance rate trend for site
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
   * Get asset utilization trend for site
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

  /**
   * Get total assets trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/total-assets/organization/:organizationId')
  async getGlobalTotalAssetsTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalTotalAssetsTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }

  /**
   * Get good health trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/good-health/organization/:organizationId')
  async getGlobalGoodHealthTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalGoodHealthTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }

  /**
   * Get needing repair trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/needing-repair/organization/:organizationId')
  async getGlobalNeedingRepairTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalNeedingRepairTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }

  /**
   * Get lost/missing trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/lost-missing/organization/:organizationId')
  async getGlobalLostMissingTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalLostMissingTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }

  /**
   * Get compliance trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/compliance/organization/:organizationId')
  async getGlobalComplianceTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalComplianceTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }

  /**
   * Get asset utilization trend for global dashboard
   */
  @UseGuards(JwtAuthGuard)
  @Get('trends/asset-utilization/organization/:organizationId')
  async getGlobalAssetUtilizationTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('days', ParseIntPipe) days?: number,
  ) {
    return this.insightService.getGlobalAssetUtilizationTrend(
      req.user.id,
      organizationId,
      days || 30,
    );
  }
}
