import {
  Controller,
  Get,
  UseGuards,
  Request,
  Param,
  ParseIntPipe,
  Query,
  Patch,
  Post,
  Body,
  BadRequestException,
} from '@nestjs/common';
import { Request as ExpressRequest } from 'express';
import { InsightService } from './insight.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AgentAlert,
  AgentType,
  AlertStatus,
} from './entities/agent-alert.entity';
import { AGENT_CACHE_KEYS } from '../shared/constants/cache-keys.constant';
import { createHash } from 'crypto';
import {
  GetAgentAlertsDto,
  DismissAlertDto,
  IgnoreAlertDto,
  RemindMeLaterDto,
} from './dto/agent-alert.dto';
import { HealthAgentService } from './agents/health-agent.service';
import { FinanceAgentService } from './agents/finance-agent.service';
import { UtilizationAgentService } from './agents/utilization-agent.service';
import { CacheService } from '../cache/cache.service';
import { PermissionService } from '../shared/services/permission.service';
import { ComplianceAgentService } from './agents/compliance-agent.service';
import { MaintenanceAgentService } from './agents/maintenance-agent.service';
import { Site } from '../organization/entities/site.entity';
import { AgentConfigurationService } from './services/agent-configuration.service';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('insights')
@UseGuards(JwtAuthGuard)
export class InsightController {
  constructor(
    private readonly insightService: InsightService,
    @InjectRepository(AgentAlert)
    private readonly alertRepository: Repository<AgentAlert>,
    @InjectRepository(Site)
    private readonly siteRepository: Repository<Site>,
    private readonly cacheService: CacheService,
    private readonly healthAgentService: HealthAgentService,
    private readonly financeAgentService: FinanceAgentService,
    private readonly utilizationAgentService: UtilizationAgentService,
    private readonly permissionService: PermissionService,
    private readonly complianceAgentService: ComplianceAgentService,
    private readonly maintenanceAgentService: MaintenanceAgentService,
    private readonly agentConfigService: AgentConfigurationService,
  ) {}

  @Get('dashboard/global/organizations/:organizationId')
  async getGlobalDashboard(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    return this.insightService.getGlobalDashboard(req.user.id, organizationId);
  }

  @Get('dashboard/site/:siteId')
  async getSiteDashboard(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.insightService.getSiteDashboard(req.user.id, siteId);
  }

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

  @Get('agents/alerts')
  async getAgentAlerts(
    @Request() req: JwtRequest,
    @Query() dto: GetAgentAlertsDto,
  ) {
    if (!dto.siteId && !dto.organizationId) {
      throw new BadRequestException(
        'Either siteId or organizationId is required',
      );
    }

    if (dto.siteId) {
      await this.permissionService.checkUserRole(req.user.id, dto.siteId);
    } else {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        dto.organizationId!,
      );
    }

    const page = dto.page || 1;
    const limit = Math.min(dto.limit || 20, 100);

    if (page < 1) throw new BadRequestException('Page must be greater than 0');

    const filterHash = createHash('md5')
      .update(
        JSON.stringify({
          agentType: dto.agentType,
          severity: dto.severity,
          status: dto.status,
        }),
      )
      .digest('hex');

    const cacheKey = dto.siteId
      ? AGENT_CACHE_KEYS.ALERT_LIST(dto.siteId, page, limit, filterHash)
      : AGENT_CACHE_KEYS.ALERT_LIST_GLOBAL(
          dto.organizationId!,
          page,
          limit,
          filterHash,
        );

    const cached = await this.cacheService.get(cacheKey);
    if (cached) return cached;

    const skip = (page - 1) * limit;

    let query = this.alertRepository
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.asset', 'asset')
      .leftJoinAndSelect('alert.site', 'site');

    if (dto.siteId) {
      query = query.where('alert.siteId = :siteId', { siteId: dto.siteId });
    } else {
      query = query
        .leftJoin('alert.site', 's')
        .where(
          '(alert.organizationId = :organizationId OR s.organizationId = :organizationId)',
          { organizationId: dto.organizationId },
        );
    }

    if (dto.agentType) {
      query = query.andWhere('alert.agentType = :agentType', {
        agentType: dto.agentType,
      });
    }
    if (dto.severity) {
      query = query.andWhere('alert.severity = :severity', {
        severity: dto.severity,
      });
    }
    if (dto.status) {
      query = query.andWhere('alert.status = :status', { status: dto.status });
    }

    // Filter out alerts that have a future reminder date
    query = query.andWhere(
      '(alert.remindAt IS NULL OR alert.remindAt <= :now)',
      { now: new Date() },
    );

    const [alerts, total] = await query
      .orderBy('alert.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    const result = {
      message: `Found ${total} alert(s)`,
      alerts,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, result, 120);
    return result;
  }

  @Patch('agents/alerts/:alertId/tasks/:taskId')
  async updateAlertTask(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
    @Param('taskId') taskId: string,
    @Body('status') status: 'approved' | 'ignored',
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    if (!alert.metadata) {
      alert.metadata = {};
    }

    if (!alert.metadata.tasks) {
      alert.metadata.tasks = [];
    }

    const taskIndex = alert.metadata.tasks.findIndex((t) => t.id === taskId);

    if (taskIndex === -1) {
      // If task doesn't exist and it's the fallback ID "1", create it
      if (taskId === '1') {
        alert.metadata.tasks.push({
          id: '1',
          title: alert.actionRequired || 'General Review',
          info: 'Initial action',
          status: status,
        });
      } else {
        throw new BadRequestException('Task not found in alert metadata');
      }
    } else {
      alert.metadata.tasks[taskIndex].status = status;
    }
    // Mark as updated
    alert.metadata = { ...alert.metadata };

    await this.alertRepository.save(alert);

    // Clear caches
    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return { message: `Task ${status} successfully`, alert };
  }

  @Patch('agents/alerts/:alertId/dismiss')
  async dismissAlert(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
    @Body() dto: DismissAlertDto,
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    alert.status = AlertStatus.DISMISSED;
    alert.dismissedBy = req.user.id;
    alert.dismissedAt = new Date();
    alert.dismissalReason = dto.reason || '';

    await this.alertRepository.save(alert);

    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return { message: 'Alert dismissed successfully', alert };
  }

  @Patch('agents/alerts/:alertId/acknowledge')
  async acknowledgeAlert(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    alert.status = AlertStatus.ACKNOWLEDGED;
    await this.alertRepository.save(alert);

    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return { message: 'Alert acknowledged successfully', alert };
  }

  @Patch('agents/alerts/:alertId/ignore')
  async ignoreAlert(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
    @Body() dto: IgnoreAlertDto,
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    alert.status = AlertStatus.DISMISSED;
    alert.dismissedBy = req.user.id;
    alert.dismissedAt = new Date();
    alert.dismissalReason = dto.reason || 'Ignored by user';

    await this.alertRepository.save(alert);

    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return { message: 'Alert ignored successfully', alert };
  }

  @Patch('agents/alerts/:alertId/remind-later')
  async remindMeLater(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
    @Body() dto: RemindMeLaterDto,
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    let remindAt: Date;

    if (dto.remindAt) {
      remindAt = dto.remindAt;
    } else if (dto.reminderInMinutes) {
      remindAt = new Date(Date.now() + dto.reminderInMinutes * 60 * 1000);
    } else {
      // Default: remind in 24 hours
      remindAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    }

    alert.remindAt = remindAt;
    alert.remindedBy = req.user.id;
    alert.reminderCount = (alert.reminderCount || 0) + 1;

    await this.alertRepository.save(alert);

    if (alert.siteId) {
      await this.cacheService.delPattern(`agent:alerts:site:${alert.siteId}:*`);
    }
    if (alert.organizationId) {
      await this.cacheService.delPattern(
        `agent:alerts:org:${alert.organizationId}:*`,
      );
    }

    return {
      message: `Alert reminder set for ${remindAt.toISOString()}`,
      alert,
    };
  }

  @Get('agents/alerts/:alertId/reminders')
  async getAlertReminders(
    @Request() req: JwtRequest,
    @Param('alertId', ParseIntPipe) alertId: number,
  ) {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId },
      relations: ['site'],
    });

    if (!alert) throw new BadRequestException('Alert not found');

    if (alert.siteId) {
      await this.permissionService.checkUserRole(req.user.id, alert.siteId);
    } else if (alert.organizationId) {
      await this.insightService.checkUserOrganizationAccess(
        req.user.id,
        alert.organizationId,
      );
    }

    return {
      alertId,
      remindAt: alert.remindAt,
      reminderCount: alert.reminderCount,
      status:
        alert.remindAt && new Date() < alert.remindAt ? 'pending' : 'ready',
    };
  }

  @Post('agents/run/:agentType/site/:siteId')
  async runAgentForSite(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      select: ['id', 'name', 'organizationId'],
    });

    if (!site) {
      throw new BadRequestException('Site not found');
    }
    await this.permissionService.checkUserRole(req.user.id, siteId);

    const isEnabled = await this.agentConfigService.isSiteAgentEnabled(
      siteId,
      agentType as AgentType,
    );
    if (!isEnabled) {
      throw new BadRequestException(
        `${agentType} agent is not enabled for this site. Please activate it first.`,
      );
    }

    const alerts = await this.dispatchSiteAgent(agentType, siteId);
    return {
      message: `${agentType} agent completed analysis`,
      agentType,
      siteId,
      alertsGenerated: alerts.length,
      alerts,
    };
  }

  @Post('agents/run/:agentType/organization/:organizationId')
  async runAgentForOrganization(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    await this.insightService.checkUserOrganizationAccess(
      req.user.id,
      organizationId,
    );

    const isEnabled = await this.agentConfigService.isOrgAgentEnabled(
      organizationId,
      agentType as AgentType,
    );
    if (!isEnabled) {
      throw new BadRequestException(
        `${agentType} agent is not enabled for this organization. Please activate it first.`,
      );
    }

    const alerts = await this.dispatchOrgAgent(agentType, organizationId);

    return {
      message: `${agentType} agent completed organization analysis`,
      agentType,
      organizationId,
      alertsGenerated: alerts.length,
      alerts,
    };
  }

  @Get('agents/status/site/:siteId')
  async getAgentStatusForSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.permissionService.checkUserRole(req.user.id, siteId);
    return this.buildSiteAgentStatus(siteId);
  }

  @Get('agents/status/organization/:organizationId')
  async getAgentStatusForOrganization(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    await this.insightService.checkUserOrganizationAccess(
      req.user.id,
      organizationId,
    );
    return this.buildOrgAgentStatus(organizationId);
  }

  @Post('agents/run/:agentType/:siteId')
  async runAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.permissionService.checkUserRole(req.user.id, siteId);

    const isEnabled = await this.agentConfigService.isSiteAgentEnabled(
      siteId,
      agentType as AgentType,
    );
    if (!isEnabled) {
      throw new BadRequestException(
        `${agentType} agent is not enabled for this site. Please activate it first.`,
      );
    }

    const alerts = await this.dispatchSiteAgent(agentType, siteId);

    return {
      message: `${agentType} agent completed analysis`,
      agentType,
      siteId,
      alertsGenerated: alerts.length,
      alerts,
    };
  }

  /** @deprecated Use /agents/status/site/:siteId instead */
  @Get('agents/status/:siteId')
  async getAgentStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.permissionService.checkUserRole(req.user.id, siteId);
    return this.buildSiteAgentStatus(siteId);
  }

  private async dispatchSiteAgent(
    agentType: string,
    siteId: number,
  ): Promise<AgentAlert[]> {
    switch (agentType) {
      case 'health':
        return this.healthAgentService.analyzeSiteHealth(siteId);
      case 'finance':
        return this.financeAgentService.analyzeSiteFinances(siteId);
      case 'utilization':
        return this.utilizationAgentService.analyzeSiteUtilization(siteId);
      case 'compliance':
        return this.complianceAgentService.analyzeSiteCompliance(siteId);
      case 'maintenance':
        return this.maintenanceAgentService.analyzeSiteMaintenance(siteId);
      default:
        throw new BadRequestException(
          'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
        );
    }
  }

  private async dispatchOrgAgent(
    agentType: string,
    organizationId: number,
  ): Promise<AgentAlert[]> {
    switch (agentType) {
      case 'health':
        return this.healthAgentService.analyzeOrganizationHealth(
          organizationId,
        );
      case 'finance':
        return this.financeAgentService.analyzeOrganizationFinances(
          organizationId,
        );
      case 'utilization':
        return this.utilizationAgentService.analyzeOrganizationUtilization(
          organizationId,
        );
      case 'compliance':
        return this.complianceAgentService.analyzeOrganizationCompliance(
          organizationId,
        );
      case 'maintenance':
        return this.maintenanceAgentService.analyzeOrganizationMaintenance(
          organizationId,
        );
      default:
        throw new BadRequestException(
          'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
        );
    }
  }

  @Post('agents/:agentType/site/:siteId/activate')
  async activateSiteAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.permissionService.checkUserRole(req.user.id, siteId);

    const validAgentTypes = [
      'health',
      'finance',
      'utilization',
      'compliance',
      'maintenance',
    ];
    if (!validAgentTypes.includes(agentType)) {
      throw new BadRequestException(
        'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
      );
    }

    const config = await this.agentConfigService.activateSiteAgent(
      siteId,
      agentType as AgentType,
      req.user.id,
    );

    return {
      message: `${agentType} agent activated for site ${siteId}`,
      agentType,
      siteId,
      isEnabled: config.isEnabled,
    };
  }

  @Post('agents/:agentType/site/:siteId/deactivate')
  async deactivateSiteAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.permissionService.checkUserRole(req.user.id, siteId);

    const validAgentTypes = [
      'health',
      'finance',
      'utilization',
      'compliance',
      'maintenance',
    ];
    if (!validAgentTypes.includes(agentType)) {
      throw new BadRequestException(
        'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
      );
    }

    const config = await this.agentConfigService.deactivateSiteAgent(
      siteId,
      agentType as AgentType,
      req.user.id,
    );

    return {
      message: `${agentType} agent deactivated for site ${siteId}`,
      agentType,
      siteId,
      isEnabled: config.isEnabled,
    };
  }

  @Post('agents/:agentType/organization/:organizationId/activate')
  async activateOrgAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    await this.insightService.checkUserOrganizationAccess(
      req.user.id,
      organizationId,
    );

    const validAgentTypes = [
      'health',
      'finance',
      'utilization',
      'compliance',
      'maintenance',
    ];
    if (!validAgentTypes.includes(agentType)) {
      throw new BadRequestException(
        'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
      );
    }

    const config = await this.agentConfigService.activateOrgAgent(
      organizationId,
      agentType as AgentType,
      req.user.id,
    );

    return {
      message: `${agentType} agent activated for organization ${organizationId}`,
      agentType,
      organizationId,
      isEnabled: config.isEnabled,
    };
  }

  @Post('agents/:agentType/organization/:organizationId/deactivate')
  async deactivateOrgAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    await this.insightService.checkUserOrganizationAccess(
      req.user.id,
      organizationId,
    );

    const validAgentTypes = [
      'health',
      'finance',
      'utilization',
      'compliance',
      'maintenance',
    ];
    if (!validAgentTypes.includes(agentType)) {
      throw new BadRequestException(
        'Invalid agent type. Use: health, finance, utilization, compliance, or maintenance',
      );
    }

    const config = await this.agentConfigService.deactivateOrgAgent(
      organizationId,
      agentType as AgentType,
      req.user.id,
    );

    return {
      message: `${agentType} agent deactivated for organization ${organizationId}`,
      agentType,
      organizationId,
      isEnabled: config.isEnabled,
    };
  }

  private async buildSiteAgentStatus(siteId: number) {
    const [
      healthLastRun,
      financeLastRun,
      utilizationLastRun,
      complianceLastRun,
      maintenanceLastRun,
      healthEnabled,
      financeEnabled,
      utilizationEnabled,
      complianceEnabled,
      maintenanceEnabled,
    ] = await Promise.all([
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.HEALTH, siteId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.FINANCE, siteId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.UTILIZATION, siteId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.COMPLIANCE, siteId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN(AgentType.MAINTENANCE, siteId),
      ),
      this.agentConfigService.isSiteAgentEnabled(siteId, AgentType.HEALTH),
      this.agentConfigService.isSiteAgentEnabled(siteId, AgentType.FINANCE),
      this.agentConfigService.isSiteAgentEnabled(siteId, AgentType.UTILIZATION),
      this.agentConfigService.isSiteAgentEnabled(siteId, AgentType.COMPLIANCE),
      this.agentConfigService.isSiteAgentEnabled(siteId, AgentType.MAINTENANCE),
    ]);

    interface AlertCountRow {
      agentType: string;
      count: string;
    }

    const activeAlertCounts = await this.alertRepository
      .createQueryBuilder('alert')
      .select('alert.agentType', 'agentType')
      .addSelect('COUNT(*)', 'count')
      .where('alert.siteId = :siteId', { siteId })
      .andWhere('alert.status = :status', { status: AlertStatus.ACTIVE })
      .groupBy('alert.agentType')
      .getRawMany<AlertCountRow>();

    const countMap = new Map(
      activeAlertCounts.map((r) => [r.agentType, parseInt(r.count, 10)]),
    );

    return {
      siteId,
      agents: {
        health: {
          lastRun: healthLastRun || null,
          activeAlerts: countMap.get(AgentType.HEALTH) ?? 0,
          isEnabled: healthEnabled,
          status: healthEnabled ? 'Active' : 'Inactive',
        },
        finance: {
          lastRun: financeLastRun || null,
          activeAlerts: countMap.get(AgentType.FINANCE) ?? 0,
          isEnabled: financeEnabled,
          status: financeEnabled ? 'Active' : 'Inactive',
        },
        utilization: {
          lastRun: utilizationLastRun || null,
          activeAlerts: countMap.get(AgentType.UTILIZATION) ?? 0,
          isEnabled: utilizationEnabled,
          status: utilizationEnabled ? 'Active' : 'Inactive',
        },
        compliance: {
          lastRun: complianceLastRun || null,
          activeAlerts: countMap.get(AgentType.COMPLIANCE) ?? 0,
          isEnabled: complianceEnabled,
          status: complianceEnabled ? 'Active' : 'Inactive',
        },
        maintenance: {
          lastRun: maintenanceLastRun || null,
          activeAlerts: countMap.get(AgentType.MAINTENANCE) ?? 0,
          isEnabled: maintenanceEnabled,
          status: maintenanceEnabled ? 'Active' : 'Inactive',
        },
      },
      totalActiveAlerts:
        (countMap.get(AgentType.HEALTH) ?? 0) +
        (countMap.get(AgentType.FINANCE) ?? 0) +
        (countMap.get(AgentType.UTILIZATION) ?? 0) +
        (countMap.get(AgentType.COMPLIANCE) ?? 0) +
        (countMap.get(AgentType.MAINTENANCE) ?? 0),
    };
  }

  private async buildOrgAgentStatus(organizationId: number) {
    const [
      healthLastRun,
      financeLastRun,
      utilizationLastRun,
      complianceLastRun,
      maintenanceLastRun,
      healthEnabled,
      financeEnabled,
      utilizationEnabled,
      complianceEnabled,
      maintenanceEnabled,
    ] = await Promise.all([
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.HEALTH, organizationId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.FINANCE, organizationId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.UTILIZATION, organizationId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.COMPLIANCE, organizationId),
      ),
      this.cacheService.get(
        AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.MAINTENANCE, organizationId),
      ),
      this.agentConfigService.isOrgAgentEnabled(
        organizationId,
        AgentType.HEALTH,
      ),
      this.agentConfigService.isOrgAgentEnabled(
        organizationId,
        AgentType.FINANCE,
      ),
      this.agentConfigService.isOrgAgentEnabled(
        organizationId,
        AgentType.UTILIZATION,
      ),
      this.agentConfigService.isOrgAgentEnabled(
        organizationId,
        AgentType.COMPLIANCE,
      ),
      this.agentConfigService.isOrgAgentEnabled(
        organizationId,
        AgentType.MAINTENANCE,
      ),
    ]);

    interface AlertCountRow {
      agentType: string;
      count: string;
    }

    const activeAlertCounts = await this.alertRepository
      .createQueryBuilder('alert')
      .select('alert.agentType', 'agentType')
      .addSelect('COUNT(*)', 'count')
      .where('alert.organizationId = :organizationId', { organizationId })
      .andWhere('alert.status = :status', { status: AlertStatus.ACTIVE })
      .groupBy('alert.agentType')
      .getRawMany<AlertCountRow>();

    const countMap = new Map(
      activeAlertCounts.map((r) => [r.agentType, parseInt(r.count, 10)]),
    );

    return {
      organizationId,
      agents: {
        health: {
          lastRun: healthLastRun || null,
          activeAlerts: countMap.get(AgentType.HEALTH) ?? 0,
          isEnabled: healthEnabled,
          status: healthEnabled ? 'Active' : 'Inactive',
        },
        finance: {
          lastRun: financeLastRun || null,
          activeAlerts: countMap.get(AgentType.FINANCE) ?? 0,
          isEnabled: financeEnabled,
          status: financeEnabled ? 'Active' : 'Inactive',
        },
        utilization: {
          lastRun: utilizationLastRun || null,
          activeAlerts: countMap.get(AgentType.UTILIZATION) ?? 0,
          isEnabled: utilizationEnabled,
          status: utilizationEnabled ? 'Active' : 'Inactive',
        },
        compliance: {
          lastRun: complianceLastRun || null,
          activeAlerts: countMap.get(AgentType.COMPLIANCE) ?? 0,
          isEnabled: complianceEnabled,
          status: complianceEnabled ? 'Active' : 'Inactive',
        },
        maintenance: {
          lastRun: maintenanceLastRun || null,
          activeAlerts: countMap.get(AgentType.MAINTENANCE) ?? 0,
          isEnabled: maintenanceEnabled,
          status: maintenanceEnabled ? 'Active' : 'Inactive',
        },
      },
      totalActiveAlerts:
        (countMap.get(AgentType.HEALTH) ?? 0) +
        (countMap.get(AgentType.FINANCE) ?? 0) +
        (countMap.get(AgentType.UTILIZATION) ?? 0) +
        (countMap.get(AgentType.COMPLIANCE) ?? 0) +
        (countMap.get(AgentType.MAINTENANCE) ?? 0),
    };
  }
}
