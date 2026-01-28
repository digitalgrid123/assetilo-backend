import { Repository, In, Between, Not, IsNull } from 'typeorm';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue, IssueStatus } from '../asset/entities/asset-issue.entity';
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
  MaintenanceIssueData,
  SiteDashboard,
  SiteUtilization,
  TrendDataPoint,
} from './types/insight-response.types';

// ✅ Cache key constants
const INSIGHT_CACHE_KEYS = {
  GLOBAL_DASHBOARD: () => `insight:dashboard:global`,
  SITE_DASHBOARD: (siteId: number) => `insight:dashboard:site:${siteId}`,
  ASSET_HEALTH_TREND: (siteId: number, days?: number) =>
    `insight:health-trend:${siteId}:${days || 30}`,
  ASSET_LIFECYCLE: (siteId: number) => `insight:lifecycle:${siteId}`,
  ASSET_CATEGORIES: (siteId: number) => `insight:categories:${siteId}`,
  MAINTENANCE_ISSUES: (siteId: number) => `insight:maintenance:${siteId}`,
  SITE_UTILIZATION: (organizationId: number) =>
    `insight:utilization:org:${organizationId}`,
  ASSET_HEALTH_BREAKDOWN: (siteId: number) =>
    `insight:health-breakdown:${siteId}`,
  ASSET_STATE_BREAKDOWN: (siteId: number) =>
    `insight:state-breakdown:${siteId}`,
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
};

@Injectable()
export class InsightService {
  constructor(
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(AssetIssue)
    private assetIssueRepository: Repository<AssetIssue>,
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

    // Check if user is org owner
    if (org.createdBy === userId) {
      return true;
    }

    // Check if user is member of any site in this org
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
   * Calculate health metrics for assets
   */
  private async calculateHealthMetrics(
    assetIds: number[],
    previousAssetIds?: number[],
  ): Promise<AssetMetrics> {
    const total = assetIds.length;
    const previousTotal = previousAssetIds?.length || total;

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

    // Get first asset to get siteId
    const firstAsset =
      assetIds.length > 0
        ? await this.assetRepository.findOne({
            where: { id: assetIds[0] },
            select: ['siteId'],
          })
        : null;

    const siteId = firstAsset?.siteId;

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

    const lostMissingIds = healthStatuses
      .filter((h) =>
        ['lost', 'missing', 'disposed', 'decommissioned'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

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

    const lostMissingCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        healthStatusId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
      },
    });

    // Calculate compliance rate
    const compliantStatusIds: number[] = [];

    if (siteId) {
      const complianceStatuses = await this.complianceStatusRepository.find({
        where: { siteId, isActive: true },
      });

      for (const cs of complianceStatuses) {
        if (
          ['compliant', 'approved', 'passed', 'conforming'].some((keyword) =>
            cs.name.toLowerCase().includes(keyword),
          )
        ) {
          compliantStatusIds.push(cs.id);
        }
      }
    }

    const compliantCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
      },
    });

    // Calculate asset utilization (assigned assets)
    const utilizedAssetCount = await this.assetRepository.count({
      where: {
        id: In(assetIds),
        assignedToId: Not(IsNull()),
      },
    });

    // Previous period calculations
    const previousGood = previousAssetIds
      ? await this.assetRepository.count({
          where: {
            id: In(previousAssetIds),
            healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
          },
        })
      : goodHealthCount;

    const previousNeeds = previousAssetIds
      ? await this.assetRepository.count({
          where: {
            id: In(previousAssetIds),
            healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
          },
        })
      : needsRepairCount;

    const previousLost = previousAssetIds
      ? await this.assetRepository.count({
          where: {
            id: In(previousAssetIds),
            healthStatusId: In(
              lostMissingIds.length > 0 ? lostMissingIds : [-1],
            ),
          },
        })
      : lostMissingCount;

    const previousCompliant = previousAssetIds
      ? await this.assetRepository.count({
          where: {
            id: In(previousAssetIds),
            complianceStatusId: In(
              compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
            ),
          },
        })
      : compliantCount;

    const previousUtilized = previousAssetIds
      ? await this.assetRepository.count({
          where: {
            id: In(previousAssetIds),
            assignedToId: Not(IsNull()),
          },
        })
      : utilizedAssetCount;

    const calculateTrend = (
      current: number,
      previous: number,
    ): 'up' | 'down' | 'stable' => {
      if (current > previous) return 'up';
      if (current < previous) return 'down';
      return 'stable';
    };

    return {
      total: {
        count: total,
        percentage: 100,
        trend:
          total > previousTotal
            ? 'up'
            : total < previousTotal
              ? 'down'
              : 'stable',
      },
      goodHealth: {
        count: goodHealthCount,
        percentage: total > 0 ? Math.round((goodHealthCount / total) * 100) : 0,
        trend: calculateTrend(goodHealthCount, previousGood),
      },
      needingRepair: {
        count: needsRepairCount,
        percentage:
          total > 0 ? Math.round((needsRepairCount / total) * 100) : 0,
        trend: calculateTrend(needsRepairCount, previousNeeds),
      },
      lostMissing: {
        count: lostMissingCount,
        percentage:
          total > 0 ? Math.round((lostMissingCount / total) * 100) : 0,
        trend: calculateTrend(lostMissingCount, previousLost),
      },
      complianceRate: {
        count: compliantCount,
        percentage: total > 0 ? Math.round((compliantCount / total) * 100) : 0,
        trend: calculateTrend(compliantCount, previousCompliant),
      },
      assetUtilization: {
        count: utilizedAssetCount,
        percentage:
          total > 0 ? Math.round((utilizedAssetCount / total) * 100) : 0,
        trend: calculateTrend(utilizedAssetCount, previousUtilized),
      },
    };
  }

  /**
   * Get asset lifecycle breakdown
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
   * Get asset categories breakdown
   */
  private async getCategoryBreakdown(siteId: number): Promise<CategoryData[]> {
    const categories = await this.categoryRepository.find({
      where: { siteId, isActive: true },
    });

    const categoryAssets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['category'],
    });

    const total = categoryAssets.length;

    const categoryMap = new Map<number, number>();
    categoryAssets.forEach((asset) => {
      if (asset.categoryId) {
        categoryMap.set(
          asset.categoryId,
          (categoryMap.get(asset.categoryId) || 0) + 1,
        );
      }
    });

    return categories
      .map((category) => ({
        name: category.name,
        count: categoryMap.get(category.id) || 0,
        percentage:
          total > 0
            ? Math.round(((categoryMap.get(category.id) || 0) / total) * 100)
            : 0,
      }))
      .filter((cat) => cat.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  /**
   * Get maintenance issues breakdown
   */
  private async getMaintenanceIssuesBreakdown(
    siteId: number,
  ): Promise<MaintenanceIssueData[]> {
    const categories = await this.categoryRepository.find({
      where: { siteId, isActive: true },
    });

    const assets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      select: ['id', 'categoryId'],
    });

    const assetsByCategory = new Map<number, number[]>();
    assets.forEach((asset) => {
      if (asset.categoryId) {
        if (!assetsByCategory.has(asset.categoryId)) {
          assetsByCategory.set(asset.categoryId, []);
        }
        assetsByCategory.get(asset.categoryId)!.push(asset.id);
      }
    });

    const result: MaintenanceIssueData[] = [];

    for (const category of categories) {
      const assetIds = assetsByCategory.get(category.id) || [];

      if (assetIds.length === 0) continue;

      const openCount = await this.assetIssueRepository.count({
        where: {
          assetId: In(assetIds),
          status: IssueStatus.REPORTED,
          isActive: true,
        },
      });

      const resolvedCount = await this.assetIssueRepository.count({
        where: {
          assetId: In(assetIds),
          status: IssueStatus.RESOLVED,
          isActive: true,
        },
      });

      if (openCount > 0 || resolvedCount > 0) {
        result.push({
          name: category.name,
          openCount,
          resolvedCount,
          totalCount: openCount + resolvedCount,
        });
      }
    }

    return result.sort((a, b) => b.openCount - a.openCount).slice(0, 5);
  }

  /**
   * Get health trend over time
   */
  private async getHealthTrend(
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
   * Get lost/missing assets trend
   */
  private async getLostMissingTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const lostMissingIds = healthStatuses
      .filter((h) =>
        ['lost', 'missing', 'disposed', 'decommissioned'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const assets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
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
   * Get critical assets
   */
  private async getCriticalAssets(
    siteId: number,
    limit: number = 5,
  ): Promise<
    Array<{
      id: number;
      name: string;
      assetTagId: string | null;
      healthStatus: string;
      category: string;
    }>
  > {
    const healthStatuses = await this.healthStatusRepository.find();
    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((keyword) =>
          h.name.toLowerCase().includes(keyword),
        ),
      )
      .map((h) => h.id);

    const criticalAssets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
      },
      relations: ['healthStatus', 'category'],
      take: limit,
    });

    return criticalAssets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      assetTagId: asset.assetTagId || null,
      healthStatus: asset.healthStatus?.name || 'Unknown',
      category: asset.category?.name || 'Unknown',
    }));
  }

  /**
   * Get overdue maintenance count
   */
  private async getOverdueMaintenanceCount(siteId: number): Promise<number> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return this.assetRepository.count({
      where: {
        siteId,
        isActive: true,
        nextMaintenanceDate: Between(
          new Date('1900-01-01'),
          new Date(today.getTime() - 1),
        ),
      },
    });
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

    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_DASHBOARD();
    const cached = await this.cacheService.get<GlobalDashboard>(cacheKey);
    if (cached && cached.organizationId === organizationId) {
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
      select: ['id', 'siteId'],
    });

    const assetMetrics = await this.calculateHealthMetrics(
      allAssets.map((a) => a.id),
    );

    const siteUtilizations = await Promise.all(
      sites.map((site) => this.getSiteUtilization(site.id)),
    );

    const healthTrend = await this.getHealthTrend(siteIds[0] || 0, 30);

    const categories = await this.categoryRepository.find({
      where: { organizationId, isActive: true },
    });

    const categoryAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      relations: ['category'],
    });

    const categoryMap = new Map<number, number>();
    categoryAssets.forEach((asset) => {
      if (asset.categoryId) {
        categoryMap.set(
          asset.categoryId,
          (categoryMap.get(asset.categoryId) || 0) + 1,
        );
      }
    });

    const topCategories = categories
      .map((category) => ({
        name: category.name,
        count: categoryMap.get(category.id) || 0,
        percentage:
          categoryAssets.length > 0
            ? Math.round(
                ((categoryMap.get(category.id) || 0) / categoryAssets.length) *
                  100,
              )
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
      overallHealthTrend: healthTrend,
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
      maintenanceIssues,
      healthTrend,
      criticalAssets,
      overdueCount,
    ] = await Promise.all([
      this.calculateHealthMetrics(assetIds),
      this.getLifecycleBreakdown(siteId),
      this.getCategoryBreakdown(siteId),
      this.getMaintenanceIssuesBreakdown(siteId),
      this.getHealthTrend(siteId, 30),
      this.getCriticalAssets(siteId, 5),
      this.getOverdueMaintenanceCount(siteId),
    ]);

    const result: SiteDashboard = {
      siteId,
      siteName: site.name,
      organizationId: site.organizationId,
      organizationName: site.organization.name,
      assetMetrics,
      lifecycleBreakdown,
      categoryBreakdown,
      maintenanceIssues,
      healthTrend,
      criticalAssets,
      overdueMaintenanceCount: overdueCount,
      lastUpdated: new Date(),
    };

    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get health status breakdown
   */
  async getHealthStatusBreakdown(userId: number, siteId: number) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.ASSET_HEALTH_BREAKDOWN(siteId);
    const cached = await this.cacheService.get<
      Array<{
        name: string;
        count: number;
        percentage: number;
        color: string | null;
      }>
    >(cacheKey);
    if (cached) {
      return cached;
    }

    const healthStatuses = await this.healthStatusRepository.find({
      where: { siteId, isActive: true },
    });

    const totalAssets = await this.assetRepository.count({
      where: { siteId, isActive: true },
    });

    const result = await Promise.all(
      healthStatuses.map(async (status) => {
        const count = await this.assetRepository.count({
          where: { siteId, healthStatusId: status.id, isActive: true },
        });

        return {
          name: status.name,
          count,
          percentage:
            totalAssets > 0 ? Math.round((count / totalAssets) * 100) : 0,
          color: status.color || null,
        };
      }),
    );

    const filtered = result
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);

    await this.cacheService.set(cacheKey, filtered, 1800);

    return filtered;
  }

  /**
   * Get asset state breakdown
   */
  async getAssetStateBreakdown(userId: number, siteId: number) {
    await this.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.ASSET_STATE_BREAKDOWN(siteId);
    const cached = await this.cacheService.get<
      Array<{
        name: string;
        count: number;
        percentage: number;
      }>
    >(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.getLifecycleBreakdown(siteId);

    await this.cacheService.set(cacheKey, result, 1800);

    return result;
  }

  /**
   * Get total assets trend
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
   * Get good health trend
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
   * Get needing repair trend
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
   * Get lost/missing trend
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
   * Get compliance trend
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
   * Get asset utilization trend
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
   * Invalidate site insight caches
   */
  async invalidateSiteInsightCaches(siteId: number): Promise<void> {
    const promises = [
      this.cacheService.del(INSIGHT_CACHE_KEYS.SITE_DASHBOARD(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.ASSET_HEALTH_TREND(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.ASSET_LIFECYCLE(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.ASSET_CATEGORIES(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.MAINTENANCE_ISSUES(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.ASSET_HEALTH_BREAKDOWN(siteId)),
      this.cacheService.del(INSIGHT_CACHE_KEYS.ASSET_STATE_BREAKDOWN(siteId)),
      this.cacheService.delPattern(`insight:trend:*:${siteId}:*`),
    ];
    await Promise.all(promises);
  }

  /**
   * Invalidate global dashboard cache
   */
  async invalidateGlobalDashboardCache(): Promise<void> {
    await this.cacheService.del(INSIGHT_CACHE_KEYS.GLOBAL_DASHBOARD());
  }
}
