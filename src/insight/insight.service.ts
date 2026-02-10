import { Repository, In, Between, Not, IsNull } from 'typeorm';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Asset } from '../asset/entities/asset.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import { Category } from '../global-attributes/entities/category.entity';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';
import { CacheService } from '../cache/cache.service';
import {
  AssetMetrics,
  CategoryData,
  GlobalDashboard,
  LifecycleStateData,
  SiteDashboard,
  SiteUtilization,
  TrendDataPoint,
} from './types/insight-response.types';

// ✅ Cache key constants - ONLY USED KEYS
const INSIGHT_CACHE_KEYS = {
  SITE_DASHBOARD: (siteId: number) => `insight:dashboard:site:${siteId}`,
  GLOBAL_DASHBOARD: (organizationId: number) =>
    `insight:dashboard:global:${organizationId}`,
  TOTAL_ASSETS_TREND: (siteId: number, days?: number) =>
    `insight:trend:total-assets:${siteId}:${days || 30}`,
  GOOD_HEALTH_TREND: (siteId: number, days?: number) =>
    `insight:trend:good-health:${siteId}:${days || 30}`,
  NEEDING_REPAIR_TREND: (siteId: number, days?: number) =>
    `insight:trend:needing-repair:${siteId}:${days || 30}`,
  LOST_MISSING_TREND: (siteId: number, days?: number) =>
    `insight:trend:lost-missing:${siteId}:${days || 30}`,
  COMPLIANCE_TREND: (siteId: number, days?: number) =>
    `insight:trend:compliance:${siteId}:${days || 30}`,
  ASSET_UTILIZATION_TREND: (siteId: number, days?: number) =>
    `insight:trend:asset-utilization:${siteId}:${days || 30}`,
  GLOBAL_TOTAL_ASSETS_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:total-assets:${organizationId}:${days || 30}`,
  GLOBAL_GOOD_HEALTH_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:good-health:${organizationId}:${days || 30}`,
  GLOBAL_NEEDING_REPAIR_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:needing-repair:${organizationId}:${days || 30}`,
  GLOBAL_LOST_MISSING_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:lost-missing:${organizationId}:${days || 30}`,
  GLOBAL_COMPLIANCE_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:compliance:${organizationId}:${days || 30}`,
  GLOBAL_ASSET_UTILIZATION_TREND: (organizationId: number, days?: number) =>
    `insight:trend:global:asset-utilization:${organizationId}:${days || 30}`,
};

@Injectable()
export class InsightService {
  constructor(
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
    @InjectRepository(HealthStatus)
    private healthStatusRepository: Repository<HealthStatus>,
    @InjectRepository(ComplianceStatus)
    private complianceStatusRepository: Repository<ComplianceStatus>,
    private cacheService: CacheService,
  ) {}

  private async checkUserRole(
    userId: number,
    siteId: number,
  ): Promise<SiteMemberRole> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    if (site.organization.createdBy === userId) {
      return SiteMemberRole.SUPERADMIN;
    }

    const member = await this.siteMemberRepository.findOne({
      where: {
        siteId,
        userId,
        status: InvitationStatus.ACTIVE,
      },
    });

    if (!member) {
      throw new ForbiddenException('User is not a member of this site');
    }

    return member.role;
  }

  private async canAccessOrganization(
    userId: number,
    organizationId: number,
  ): Promise<boolean> {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    if (org.createdBy === userId) {
      return true;
    }

    const member = await this.siteMemberRepository.findOne({
      where: {
        site: { organizationId },
        userId,
        status: InvitationStatus.ACTIVE,
      },
      relations: ['site'],
    });

    return !!member;
  }

  /**
   * ✅ FIXED: Calculate health metrics for assets
   * Now uses AssetState for Lost/Missing instead of HealthStatus
   * Handles both single-site and multi-site scenarios
   */
  private async calculateHealthMetrics(
    assetIds: number[],
    siteIds?: number[], // Optional: for multi-site (global) metrics
  ): Promise<AssetMetrics> {
    const total = assetIds.length;

    if (total === 0) {
      return {
        total: { count: 0, percentage: 0, trend: 'stable' },
        goodHealth: { count: 0, percentage: 0, trend: 'stable' },
        needingRepair: { count: 0, percentage: 0, trend: 'stable' },
        lostMissing: { count: 0, percentage: 0, trend: 'stable' },
        complianceRate: { count: 0, percentage: 0, trend: 'stable' },
        assetUtilization: { count: 0, percentage: 0, trend: 'stable' },
      };
    }

    const healthStatuses = await this.healthStatusRepository.find();

    const goodHealthIds = healthStatuses
      .filter((h) =>
        ['excellent', 'good', 'operational'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    // ✅ FIX: Get lost/missing from AssetState
    // Fetch asset states for the relevant sites
    let assetStates: AssetState[] = [];

    if (siteIds && siteIds.length > 0) {
      // Multi-site scenario (global metrics)
      assetStates = await this.assetStateRepository.find({
        where: { siteId: In(siteIds), isActive: true },
      });
    } else {
      // Single-site scenario - get siteId from first asset
      const firstAsset =
        assetIds.length > 0
          ? await this.assetRepository.findOne({
              where: { id: assetIds[0] },
              select: ['siteId'],
            })
          : null;

      if (firstAsset?.siteId) {
        assetStates = await this.assetStateRepository.find({
          where: { siteId: firstAsset.siteId, isActive: true },
        });
      }
    }

    const lostMissingStateIds = assetStates
      .filter((s) => {
        const nameLower = s.name.toLowerCase();
        return (
          nameLower.includes('lost') ||
          nameLower.includes('missing') ||
          nameLower.includes('disposed') ||
          nameLower.includes('decommissioned') ||
          nameLower === 'lost/missing'
        );
      })
      .map((s) => s.id);

    const goodHealthCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
      },
    });

    const needsRepairCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
      },
    });

    // ✅ FIX: Count lost/missing using assetStateId instead of healthStatusId
    const lostMissingCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        assetStateId: In(
          lostMissingStateIds.length > 0 ? lostMissingStateIds : [-1],
        ),
      },
    });

    // Get compliance statuses for the relevant sites
    let complianceStatuses: ComplianceStatus[] = [];

    if (siteIds && siteIds.length > 0) {
      // Multi-site scenario
      complianceStatuses = await this.complianceStatusRepository.find({
        where: { siteId: In(siteIds), isActive: true },
      });
    } else {
      // Single-site scenario
      const firstAsset =
        assetIds.length > 0
          ? await this.assetRepository.findOne({
              where: { id: assetIds[0] },
              select: ['siteId'],
            })
          : null;

      if (firstAsset?.siteId) {
        complianceStatuses = await this.complianceStatusRepository.find({
          where: { siteId: firstAsset.siteId, isActive: true },
        });
      }
    }

    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((keyword) =>
          cs.name.toLowerCase().includes(keyword),
        ),
      )
      .map((cs) => cs.id);

    const compliantCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
      },
    });

    const utilizedAssetCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        assignedToId: Not(IsNull()),
      },
    });

    return {
      total: {
        count: total,
        percentage: 100,
        trend: 'stable',
      },
      goodHealth: {
        count: goodHealthCount,
        percentage: total > 0 ? Math.round((goodHealthCount / total) * 100) : 0,
        trend: 'stable',
      },
      needingRepair: {
        count: needsRepairCount,
        percentage:
          total > 0 ? Math.round((needsRepairCount / total) * 100) : 0,
        trend: 'stable',
      },
      lostMissing: {
        count: lostMissingCount,
        percentage:
          total > 0 ? Math.round((lostMissingCount / total) * 100) : 0,
        trend: 'stable',
      },
      complianceRate: {
        count: compliantCount,
        percentage: total > 0 ? Math.round((compliantCount / total) * 100) : 0,
        trend: 'stable',
      },
      assetUtilization: {
        count: utilizedAssetCount,
        percentage:
          total > 0 ? Math.round((utilizedAssetCount / total) * 100) : 0,
        trend: 'stable',
      },
    };
  }

  /**
   * Get asset lifecycle breakdown for a site
   */
  private async getLifecycleBreakdown(
    siteId: number,
  ): Promise<LifecycleStateData[]> {
    const states = await this.assetStateRepository.find({
      where: { siteId, isActive: true },
    });

    const stateAssets = await this.assetRepository
      .createQueryBuilder('asset')
      .where('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true })
      .leftJoinAndSelect('asset.assetState', 'state')
      .getMany();

    const total = stateAssets.length;

    const stateMap = new Map<number, number>();
    stateAssets.forEach((asset) => {
      if (asset.assetStateId) {
        stateMap.set(
          asset.assetStateId,
          (stateMap.get(asset.assetStateId) || 0) + 1,
        );
      }
    });

    return states.map((state) => ({
      name: state.name,
      count: stateMap.get(state.id) || 0,
      percentage:
        total > 0
          ? Math.round(((stateMap.get(state.id) || 0) / total) * 100)
          : 0,
    }));
  }

  /**
   * Get asset lifecycle breakdown for organization (across all sites)
   */
  private async getGlobalLifecycleBreakdown(
    organizationId: number,
  ): Promise<LifecycleStateData[]> {
    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const siteIds = sites.map((s) => s.id);

    const stateAssets = await this.assetRepository
      .createQueryBuilder('asset')
      .where('asset.siteId IN (:...siteIds)', { siteIds })
      .andWhere('asset.isActive = :isActive', { isActive: true })
      .leftJoinAndSelect('asset.assetState', 'state')
      .getMany();

    const total = stateAssets.length;

    const stateMap = new Map<string, number>();

    stateAssets.forEach((asset) => {
      if (asset.assetState) {
        const stateName = asset.assetState.name;
        stateMap.set(stateName, (stateMap.get(stateName) || 0) + 1);
      }
    });

    const uniqueStateNames = new Set(
      stateAssets.map((a) => a.assetState?.name).filter(Boolean),
    );

    return Array.from(uniqueStateNames)
      .map((stateName) => ({
        name: stateName as string,
        count: stateMap.get(stateName as string) || 0,
        percentage:
          total > 0
            ? Math.round(
                ((stateMap.get(stateName as string) || 0) / total) * 100,
              )
            : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }

  /**
   * Get asset categories breakdown
   */
  private async getCategoryBreakdown(siteId: number): Promise<CategoryData[]> {
    const categoryAssets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['category'],
    });

    const total = categoryAssets.length;

    if (total === 0) {
      return [];
    }

    const categoryMap = new Map<string, number>();
    categoryAssets.forEach((asset) => {
      if (asset.category && asset.category.name) {
        const categoryName = asset.category.name;
        categoryMap.set(categoryName, (categoryMap.get(categoryName) || 0) + 1);
      }
    });

    const result = Array.from(categoryMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        percentage: Math.round((count / total) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return result;
  }

  /**
   * Get total assets trend
   */
  private async getTotalAssetsTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * Get good health assets trend
   */
  private async getGoodHealthTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const goodHealthIds = healthStatuses
      .filter((h) =>
        ['excellent', 'good', 'operational'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * Get needing repair assets trend
   */
  private async getNeedingRepairTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * ✅ FIXED: Get lost/missing assets trend
   * Now uses AssetState instead of HealthStatus
   */
  private async getLostMissingTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // ✅ FIX: Get from AssetState for this specific site
    const assetStates = await this.assetStateRepository.find({
      where: { siteId, isActive: true },
    });

    const lostMissingIds = assetStates
      .filter((s) => {
        const nameLower = s.name.toLowerCase();
        return (
          nameLower.includes('lost') ||
          nameLower.includes('missing') ||
          nameLower.includes('disposed') ||
          nameLower.includes('decommissioned') ||
          nameLower === 'lost/missing'
        );
      })
      .map((s) => s.id);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        assetStateId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * Get compliance assets trend
   */
  private async getComplianceTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const complianceStatuses = await this.complianceStatusRepository.find({
      where: { siteId, isActive: true },
    });

    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((keyword) =>
          cs.name.toLowerCase().includes(keyword),
        ),
      )
      .map((cs) => cs.id);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * Get asset utilization trend
   */
  private async getAssetUtilizationTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        assignedToId: Not(IsNull()),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    return result;
  }

  /**
   * Get site utilization
   */
  private async getSiteUtilization(siteId: number): Promise<SiteUtilization> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const totalAssets = await this.assetRepository.count({
      where: { siteId, isActive: true },
    });

    const activeAssets = await this.assetRepository.count({
      where: { siteId, isActive: true, assignedToId: Not(IsNull()) },
    });

    const utilization =
      totalAssets > 0 ? Math.round((activeAssets / totalAssets) * 100) : 0;

    return {
      siteId,
      siteName: site.name,
      utilizationPercentage: utilization,
      totalAssets,
      activeAssets,
    };
  }

  /**
   * Get global dashboard
   */
  async getGlobalDashboard(
    userId: number,
    organizationId: number,
  ): Promise<GlobalDashboard> {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_DASHBOARD(organizationId);
    const cached = await this.cacheService.get<GlobalDashboard>(cacheKey);
    if (cached) {
      return cached;
    }

    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    const siteIds = sites.map((s) => s.id);
    const allAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      select: ['id'],
    });

    const assetIds = allAssets.map((a) => a.id);
    const assetMetrics = await this.calculateHealthMetrics(assetIds, siteIds); // Pass siteIds for multi-site metrics

    const siteUtilizations = await Promise.all(
      sites.map((site) => this.getSiteUtilization(site.id)),
    );

    const lifecycleBreakdown =
      await this.getGlobalLifecycleBreakdown(organizationId);

    const categoryAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      relations: ['category'],
    });

    const categoryMap = new Map<string, number>();
    categoryAssets.forEach((asset) => {
      if (asset.category) {
        const categoryName = asset.category.name;
        categoryMap.set(categoryName, (categoryMap.get(categoryName) || 0) + 1);
      }
    });

    const topCategories = Array.from(categoryMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        percentage:
          categoryAssets.length > 0
            ? Math.round((count / categoryAssets.length) * 100)
            : 0,
      }))
      .filter((cat) => cat.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const result: GlobalDashboard = {
      organizationId,
      organizationName: org.name,
      totalSites: sites.length,
      totalAssets: allAssets.length,
      assetMetrics,
      topCategories,
      lifecycleBreakdown,
      siteUtilization: siteUtilizations,
      lastUpdated: new Date(),
    };

    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get site dashboard
   */
  async getSiteDashboard(
    userId: number,
    siteId: number,
  ): Promise<SiteDashboard> {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.SITE_DASHBOARD(siteId);
    const cached = await this.cacheService.get<SiteDashboard>(cacheKey);
    if (cached) {
      return cached;
    }

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const assets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      select: ['id'],
    });

    const assetIds = assets.map((a) => a.id);

    const [
      assetMetrics,
      lifecycleBreakdown,
      categoryBreakdown,
      siteUtilization,
    ] = await Promise.all([
      this.calculateHealthMetrics(assetIds),
      this.getLifecycleBreakdown(siteId),
      this.getCategoryBreakdown(siteId),
      this.getSiteUtilization(siteId),
    ]);

    const result: SiteDashboard = {
      siteId,
      siteName: site.name,
      organizationId: site.organizationId,
      organizationName: site.organization.name,
      assetMetrics,
      lifecycleBreakdown,
      topCategories: categoryBreakdown,
      siteUtilization: [siteUtilization],
      lastUpdated: new Date(),
    };

    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get total assets trend for site
   */
  async getTotalAssetsTrend(userId: number, siteId: number, days: number = 30) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.TOTAL_ASSETS_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getTotalAssetsTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get good health trend for site
   */
  async getGoodHealthTrend(userId: number, siteId: number, days: number = 30) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.GOOD_HEALTH_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getGoodHealthTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get needing repair trend for site
   */
  async getNeedingRepairTrend(
    userId: number,
    siteId: number,
    days: number = 30,
  ) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.NEEDING_REPAIR_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getNeedingRepairTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get lost/missing trend for site
   */
  async getLostMissingTrend(userId: number, siteId: number, days: number = 30) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.LOST_MISSING_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getLostMissingTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get compliance trend for site
   */
  async getComplianceTrend(userId: number, siteId: number, days: number = 30) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.COMPLIANCE_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getComplianceTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get asset utilization trend for site
   */
  async getAssetUtilizationTrend(
    userId: number,
    siteId: number,
    days: number = 30,
  ) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.ASSET_UTILIZATION_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getAssetUtilizationTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get global total assets trend
   */
  async getGlobalTotalAssetsTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_TOTAL_ASSETS_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * Get global good health trend
   */
  async getGlobalGoodHealthTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_GOOD_HEALTH_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const healthStatuses = await this.healthStatusRepository.find();
    const goodHealthIds = healthStatuses
      .filter((h) =>
        ['excellent', 'good', 'operational'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * Get global needing repair trend
   */
  async getGlobalNeedingRepairTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_NEEDING_REPAIR_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const healthStatuses = await this.healthStatusRepository.find();
    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * ✅ FIXED: Get global lost/missing trend
   * Now uses AssetState instead of HealthStatus
   */
  async getGlobalLostMissingTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_LOST_MISSING_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);

    // ✅ FIX: Get from AssetState for all sites in the organization
    const assetStates = await this.assetStateRepository.find({
      where: { siteId: In(siteIds), isActive: true },
    });

    const lostMissingIds = assetStates
      .filter((s) => {
        const nameLower = s.name.toLowerCase();
        return (
          nameLower.includes('lost') ||
          nameLower.includes('missing') ||
          nameLower.includes('disposed') ||
          nameLower.includes('decommissioned') ||
          nameLower === 'lost/missing'
        );
      })
      .map((s) => s.id);

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        assetStateId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * Get global compliance trend
   */
  async getGlobalComplianceTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_COMPLIANCE_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const complianceStatuses = await this.complianceStatusRepository.find();

    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((keyword) =>
          cs.name.toLowerCase().includes(keyword),
        ),
      )
      .map((cs) => cs.id);

    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * Get global asset utilization trend
   */
  async getGlobalAssetUtilizationTrend(
    userId: number,
    organizationId: number,
    days: number = 30,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }

    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_ASSET_UTILIZATION_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        assignedToId: Not(IsNull()),
        createdAt: Between(startDate, endDate),
      },
      order: { createdAt: 'ASC' },
    });

    const trendMap = new Map<string, number>();
    assets.forEach((asset) => {
      const dateStr = asset.createdAt.toISOString().split('T')[0];
      trendMap.set(dateStr, (trendMap.get(dateStr) || 0) + 1);
    });

    const result: TrendDataPoint[] = [];
    let cumulativeCount = 0;

    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const dateStr = currentDate.toISOString().split('T')[0];

      cumulativeCount += trendMap.get(dateStr) || 0;

      result.push({
        date: dateStr,
        value: cumulativeCount,
        count: trendMap.get(dateStr) || 0,
      });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  /**
   * Invalidate site insight caches
   */
  async invalidateSiteInsightCaches(siteId: number): Promise<void> {
    const promises = [
      this.cacheService.del(INSIGHT_CACHE_KEYS.SITE_DASHBOARD(siteId)),
      this.cacheService.delPattern(`insight:trend:*:${siteId}:*`),
    ];
    await Promise.all(promises);
  }

  /**
   * Invalidate global insight caches
   */
  async invalidateGlobalInsightCaches(organizationId: number): Promise<void> {
    const promises = [
      this.cacheService.del(
        INSIGHT_CACHE_KEYS.GLOBAL_DASHBOARD(organizationId),
      ),
      this.cacheService.delPattern(
        `insight:trend:global:*:${organizationId}:*`,
      ),
    ];
    await Promise.all(promises);
  }
}
