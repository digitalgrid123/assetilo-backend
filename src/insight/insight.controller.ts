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
  AlertScope,
} from './entities/agent-alert.entity';
import { AGENT_CACHE_KEYS } from '../shared/constants/cache-keys.constant';
import { createHash } from 'crypto';
import { GetAgentAlertsDto, DismissAlertDto } from './dto/agent-alert.dto';
import { HealthAgentService } from './agents/health-agent.service';
import { FinanceAgentService } from './agents/finance-agent.service';
import { UtilizationAgentService } from './agents/utilization-agent.service';
import { CacheService } from '../cache/cache.service';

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
    private readonly cacheService: CacheService,
    private readonly healthAgentService: HealthAgentService,
    private readonly financeAgentService: FinanceAgentService,
    private readonly utilizationAgentService: UtilizationAgentService,
  ) {}

  // ─── Dashboard endpoints ──────────────────────────────────────────────────────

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

  // ─── Site trend endpoints ──────────────────────────────────────────────────────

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

  // ─── Global trend endpoints ───────────────────────────────────────────────────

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

  // ═══════════════════════════════════════════════════════════════
  // AGENT ENDPOINTS
  // ═══════════════════════════════════════════════════════════════

  /**
   * Get alerts — supports both site-scoped and global (org-scoped) queries.
   *
   * Site-scoped:   GET /insights/agents/alerts?siteId=1
   * Global:        GET /insights/agents/alerts?organizationId=1&scope=global
   */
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

    // Access check
    if (dto.siteId) {
      await this.insightService.checkUserRole(req.user.id, dto.siteId);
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
          scope: dto.scope,
        }),
      )
      .digest('hex');

    // Separate cache keys for site vs global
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

    // Scope the query
    if (dto.siteId) {
      query = query.where('alert.siteId = :siteId', { siteId: dto.siteId });
    } else {
      // For global: return org-level alerts AND all site-level alerts within the org
      query = query
        .leftJoin('site', 's', 's.id = alert.siteId')
        .where(
          '(alert.organizationId = :organizationId OR s.organizationId = :organizationId)',
          { organizationId: dto.organizationId },
        );
    }

    // Optional filters
    if (dto.scope) {
      query = query.andWhere('alert.scope = :scope', { scope: dto.scope });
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

    // Check access based on scope
    if (alert.siteId) {
      await this.insightService.checkUserRole(req.user.id, alert.siteId);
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
      await this.insightService.checkUserRole(req.user.id, alert.siteId);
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

  /**
   * Run agent — supports site-specific or organization-wide.
   *
   * Site:   POST /insights/agents/run/health/site/1
   * Global: POST /insights/agents/run/health/organization/1
   */
  @Post('agents/run/:agentType/site/:siteId')
  async runAgentForSite(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.insightService.checkUserRole(req.user.id, siteId);

    const alerts = await this.dispatchSiteAgent(agentType, siteId);

    return {
      message: `${agentType} agent completed site analysis`,
      scope: AlertScope.SITE,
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

    const alerts = await this.dispatchOrgAgent(agentType, organizationId);

    return {
      message: `${agentType} agent completed organization analysis`,
      scope: AlertScope.GLOBAL,
      agentType,
      organizationId,
      alertsGenerated: alerts.length,
      alerts,
    };
  }

  /**
   * Agent status — site or org level.
   *
   * Site:   GET /insights/agents/status/site/1
   * Global: GET /insights/agents/status/organization/1
   */
  @Get('agents/status/site/:siteId')
  async getAgentStatusForSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.insightService.checkUserRole(req.user.id, siteId);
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

  // ─── Keep old route for backwards compatibility ───────────────────────────────

  /** @deprecated Use /agents/run/:agentType/site/:siteId instead */
  @Post('agents/run/:agentType/:siteId')
  async runAgent(
    @Request() req: JwtRequest,
    @Param('agentType') agentType: string,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    await this.insightService.checkUserRole(req.user.id, siteId);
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
    await this.insightService.checkUserRole(req.user.id, siteId);
    return this.buildSiteAgentStatus(siteId);
  }

  // ─── Private helpers ──────────────────────────────────────────────────────────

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
      default:
        throw new BadRequestException(
          'Invalid agent type. Use: health, finance, or utilization',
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
      default:
        throw new BadRequestException(
          'Invalid agent type. Use: health, finance, or utilization',
        );
    }
  }

  private async buildSiteAgentStatus(siteId: number) {
    const [healthLastRun, financeLastRun, utilizationLastRun] =
      await Promise.all([
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN(AgentType.HEALTH, siteId),
        ),
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN(AgentType.FINANCE, siteId),
        ),
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN(AgentType.UTILIZATION, siteId),
        ),
      ]);

    const [healthAlerts, financeAlerts, utilizationAlerts] = await Promise.all([
      this.alertRepository.count({
        where: {
          siteId,
          agentType: AgentType.HEALTH,
          status: AlertStatus.ACTIVE,
        },
      }),
      this.alertRepository.count({
        where: {
          siteId,
          agentType: AgentType.FINANCE,
          status: AlertStatus.ACTIVE,
        },
      }),
      this.alertRepository.count({
        where: {
          siteId,
          agentType: AgentType.UTILIZATION,
          status: AlertStatus.ACTIVE,
        },
      }),
    ]);

    return {
      siteId,
      scope: AlertScope.SITE,
      agents: {
        health: { lastRun: healthLastRun || null, activeAlerts: healthAlerts },
        finance: {
          lastRun: financeLastRun || null,
          activeAlerts: financeAlerts,
        },
        utilization: {
          lastRun: utilizationLastRun || null,
          activeAlerts: utilizationAlerts,
        },
      },
      totalActiveAlerts: healthAlerts + financeAlerts + utilizationAlerts,
    };
  }

  private async buildOrgAgentStatus(organizationId: number) {
    const [healthLastRun, financeLastRun, utilizationLastRun] =
      await Promise.all([
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.HEALTH, organizationId),
        ),
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(AgentType.FINANCE, organizationId),
        ),
        this.cacheService.get(
          AGENT_CACHE_KEYS.LAST_RUN_GLOBAL(
            AgentType.UTILIZATION,
            organizationId,
          ),
        ),
      ]);

    // Count org-level (global scope) alerts
    const [healthAlerts, financeAlerts, utilizationAlerts] = await Promise.all([
      this.alertRepository.count({
        where: {
          organizationId,
          agentType: AgentType.HEALTH,
          status: AlertStatus.ACTIVE,
          scope: AlertScope.GLOBAL,
        },
      }),
      this.alertRepository.count({
        where: {
          organizationId,
          agentType: AgentType.FINANCE,
          status: AlertStatus.ACTIVE,
          scope: AlertScope.GLOBAL,
        },
      }),
      this.alertRepository.count({
        where: {
          organizationId,
          agentType: AgentType.UTILIZATION,
          status: AlertStatus.ACTIVE,
          scope: AlertScope.GLOBAL,
        },
      }),
    ]);

    return {
      organizationId,
      scope: AlertScope.GLOBAL,
      agents: {
        health: { lastRun: healthLastRun || null, activeAlerts: healthAlerts },
        finance: {
          lastRun: financeLastRun || null,
          activeAlerts: financeAlerts,
        },
        utilization: {
          lastRun: utilizationLastRun || null,
          activeAlerts: utilizationAlerts,
        },
      },
      totalActiveAlerts: healthAlerts + financeAlerts + utilizationAlerts,
    };
  }
}
