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

  @UseGuards(JwtAuthGuard)
  @Get('dashboard/global/organizations/:organizationId')
  async getGlobalDashboard(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    return this.insightService.getGlobalDashboard(req.user.id, organizationId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('dashboard/site/:siteId')
  async getSiteDashboard(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.insightService.getSiteDashboard(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/total-assets/site/:siteId')
  async getTotalAssetsTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getTotalAssetsTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/good-health/site/:siteId')
  async getGoodHealthTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGoodHealthTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/needing-repair/site/:siteId')
  async getNeedingRepairTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getNeedingRepairTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/lost-missing/site/:siteId')
  async getLostMissingTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getLostMissingTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/compliance/site/:siteId')
  async getComplianceTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getComplianceTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/asset-utilization/site/:siteId')
  async getAssetUtilizationTrend(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getAssetUtilizationTrend(
      req.user.id,
      siteId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/total-assets/organization/:organizationId')
  async getGlobalTotalAssetsTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalTotalAssetsTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/good-health/organization/:organizationId')
  async getGlobalGoodHealthTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalGoodHealthTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/needing-repair/organization/:organizationId')
  async getGlobalNeedingRepairTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalNeedingRepairTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/lost-missing/organization/:organizationId')
  async getGlobalLostMissingTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalLostMissingTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/compliance/organization/:organizationId')
  async getGlobalComplianceTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalComplianceTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('trends/asset-utilization/organization/:organizationId')
  async getGlobalAssetUtilizationTrend(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.insightService.getGlobalAssetUtilizationTrend(
      req.user.id,
      organizationId,
      startDate,
      endDate,
    );
  }
}
