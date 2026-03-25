import { Repository, In, Not, IsNull } from 'typeorm';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue } from '../asset/entities/asset-issue.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import {
  SiteMember,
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
  DepartmentHealthData,
  GlobalDashboard,
  LifecycleStateData,
  SiteDashboard,
  SiteUtilization,
  TrendDataPoint,
} from './types/insight-response.types';
import { PermissionService } from '../shared/services/permission.service';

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
  HEALTH_STATUSES: 'insight:health-statuses',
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
    private permissionService: PermissionService,
  ) {}

  public async checkUserOrganizationAccess(
    userId: number,
    organizationId: number,
  ): Promise<void> {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess) {
      throw new ForbiddenException(
        'You do not have access to this organization',
      );
    }
  }

  private parseDateRange(startDate?: string, endDate?: string): number {
    const DEFAULT_DAYS = 30;
    const MAX_DAYS = 90;

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      const diffMs = end.getTime() - start.getTime();
      const rawDays = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
      return Math.min(rawDays, MAX_DAYS);
    }

    return DEFAULT_DAYS;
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

  private async calculateHealthMetrics(
    assetIds: number[],
    siteIds?: number[],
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

    const cachedHealthStatuses = await this.cacheService.get<HealthStatus[]>(
      INSIGHT_CACHE_KEYS.HEALTH_STATUSES,
    );
    const healthStatuses: HealthStatus[] =
      cachedHealthStatuses ?? (await this.healthStatusRepository.find());
    if (!cachedHealthStatuses) {
      await this.cacheService.set(
        INSIGHT_CACHE_KEYS.HEALTH_STATUSES,
        healthStatuses,
        3600,
      );
    }

    const [assetStates, complianceStatuses] = await Promise.all([
      siteIds && siteIds.length > 0
        ? this.assetStateRepository.find({
            where: { siteId: In(siteIds), isActive: true },
          })
        : assetIds.length > 0
          ? this.assetRepository
              .findOne({
                where: { id: assetIds[0] },
                select: ['siteId'],
              })
              .then((firstAsset) =>
                firstAsset?.siteId
                  ? this.assetStateRepository.find({
                      where: { siteId: firstAsset.siteId, isActive: true },
                    })
                  : [],
              )
          : Promise.resolve([]),
      siteIds && siteIds.length > 0
        ? this.complianceStatusRepository.find({
            where: { siteId: In(siteIds), isActive: true },
          })
        : assetIds.length > 0
          ? this.assetRepository
              .findOne({
                where: { id: assetIds[0] },
                select: ['siteId'],
              })
              .then((firstAsset) =>
                firstAsset?.siteId
                  ? this.complianceStatusRepository.find({
                      where: { siteId: firstAsset.siteId, isActive: true },
                    })
                  : [],
              )
          : Promise.resolve([]),
    ]);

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

    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((keyword) =>
          cs.name.toLowerCase().includes(keyword),
        ),
      )
      .map((cs) => cs.id);

    const counts = await this.assetRepository
      .createQueryBuilder('a')
      .select(
        'SUM(CASE WHEN a.healthStatusId IN (:...goodHealthIds) THEN 1 ELSE 0 END)',
        'goodHealthCount',
      )
      .addSelect(
        'SUM(CASE WHEN a.healthStatusId IN (:...poorHealthIds) THEN 1 ELSE 0 END)',
        'needsRepairCount',
      )
      .addSelect(
        'SUM(CASE WHEN a.assetStateId IN (:...lostMissingStateIds) THEN 1 ELSE 0 END)',
        'lostMissingCount',
      )
      .addSelect(
        'SUM(CASE WHEN a.complianceStatusId IN (:...compliantStatusIds) THEN 1 ELSE 0 END)',
        'compliantCount',
      )
      .addSelect(
        'SUM(CASE WHEN a.assignedToId IS NOT NULL THEN 1 ELSE 0 END)',
        'utilizedAssetCount',
      )
      .where('a.id IN (:...assetIds)', {
        assetIds,
        goodHealthIds: goodHealthIds.length > 0 ? goodHealthIds : [-1],
        poorHealthIds: poorHealthIds.length > 0 ? poorHealthIds : [-1],
        lostMissingStateIds:
          lostMissingStateIds.length > 0 ? lostMissingStateIds : [-1],
        compliantStatusIds:
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
      })
      .getRawOne<{
        goodHealthCount: string | null;
        needsRepairCount: string | null;
        lostMissingCount: string | null;
        compliantCount: string | null;
        utilizedAssetCount: string | null;
      }>();

    const goodHealthCount = parseInt(counts?.goodHealthCount || '0', 10);
    const needsRepairCount = parseInt(counts?.needsRepairCount || '0', 10);
    const lostMissingCount = parseInt(counts?.lostMissingCount || '0', 10);
    const compliantCount = parseInt(counts?.compliantCount || '0', 10);
    const utilizedAssetCount = parseInt(counts?.utilizedAssetCount || '0', 10);

    return {
      total: { count: total, percentage: 100, trend: 'stable' },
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

  private async getLifecycleBreakdown(
    siteId: number,
  ): Promise<LifecycleStateData[]> {
    const states = await this.assetStateRepository.find({
      where: { siteId, isActive: true, isDefault: true, isHidden: false },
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

    return states
      .map((state) => ({
        name: state.name,
        count: stateMap.get(state.id) || 0,
        percentage:
          total > 0
            ? Math.round(((stateMap.get(state.id) || 0) / total) * 100)
            : 0,
      }))
      .filter((s) => s.count > 0);
  }

  private async getGlobalLifecycleBreakdown(
    organizationId: number,
  ): Promise<LifecycleStateData[]> {
    const sites = await this.siteRepository.find({
      where: { organizationId },
    });

    if (sites.length === 0) return [];

    const siteIds = sites.map((s) => s.id);

    const defaultVisibleStates = await this.assetStateRepository.find({
      where: {
        siteId: In(siteIds),
        isDefault: true,
        isHidden: false,
        isActive: true,
      },
    });

    if (defaultVisibleStates.length === 0) return [];

    const defaultVisibleNames = new Set(
      defaultVisibleStates.map((s) => s.name),
    );

    const stateAssets = await this.assetRepository
      .createQueryBuilder('asset')
      .where('asset.siteId IN (:...siteIds)', { siteIds })
      .andWhere('asset.isActive = :isActive', { isActive: true })
      .leftJoinAndSelect('asset.assetState', 'state')
      .getMany();

    const stateMap = new Map<string, number>();
    stateAssets.forEach((asset) => {
      if (asset.assetState && defaultVisibleNames.has(asset.assetState.name)) {
        const stateName = asset.assetState.name;
        stateMap.set(stateName, (stateMap.get(stateName) || 0) + 1);
      }
    });

    const total = Array.from(stateMap.values()).reduce((a, b) => a + b, 0);

    return Array.from(defaultVisibleNames)
      .map((stateName) => ({
        name: stateName,
        count: stateMap.get(stateName) || 0,
        percentage:
          total > 0
            ? Math.round(((stateMap.get(stateName) || 0) / total) * 100)
            : 0,
      }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count);
  }

  private async getCategoryBreakdown(siteId: number): Promise<CategoryData[]> {
    const categoryAssets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['category'],
    });

    const total = categoryAssets.length;
    if (total === 0) return [];

    const categoryMap = new Map<
      string,
      { count: number; assetIds: number[] }
    >();
    categoryAssets.forEach((asset) => {
      if (asset.category?.name) {
        const existing = categoryMap.get(asset.category.name) || {
          count: 0,
          assetIds: [],
        };
        existing.count++;
        existing.assetIds.push(asset.id);
        categoryMap.set(asset.category.name, existing);
      }
    });

    const allAssetIds = categoryAssets.map((a) => a.id);
    const issues =
      allAssetIds.length > 0
        ? await this.assetIssueRepository.find({
            where: { assetId: In(allAssetIds), isActive: true },
            select: ['assetId'],
          })
        : [];

    const issueCountMap = new Map<number, number>();
    issues.forEach((issue) => {
      issueCountMap.set(
        issue.assetId,
        (issueCountMap.get(issue.assetId) || 0) + 1,
      );
    });

    return Array.from(categoryMap.entries())
      .map(([name, { count, assetIds }]) => ({
        name,
        count,
        percentage: Math.round((count / total) * 100),
        maintenanceIssues: assetIds.reduce(
          (sum, id) => sum + (issueCountMap.get(id) || 0),
          0,
        ),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  private async getDepartmentHealthBreakdown(
    siteId: number,
  ): Promise<DepartmentHealthData[]> {
    const assets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['department', 'healthStatus'],
    });

    if (assets.length === 0) return [];

    const healthStatuses = await this.healthStatusRepository.find();

    const goodHealthIds = new Set(
      healthStatuses
        .filter((h) =>
          ['excellent', 'good', 'operational'].some((k) =>
            h.name.toLowerCase().includes(k),
          ),
        )
        .map((h) => h.id),
    );

    const poorHealthIds = new Set(
      healthStatuses
        .filter((h) =>
          ['fair', 'poor', 'degraded', 'critical'].some((k) =>
            h.name.toLowerCase().includes(k),
          ),
        )
        .map((h) => h.id),
    );

    const deptMap = new Map<
      string,
      { total: number; good: number; poor: number }
    >();

    assets.forEach((asset) => {
      if (!asset.department?.name) return;
      const dept = asset.department.name;
      const existing = deptMap.get(dept) || { total: 0, good: 0, poor: 0 };
      existing.total++;
      if (asset.healthStatusId && goodHealthIds.has(asset.healthStatusId)) {
        existing.good++;
      }
      if (asset.healthStatusId && poorHealthIds.has(asset.healthStatusId)) {
        existing.poor++;
      }
      deptMap.set(dept, existing);
    });

    return Array.from(deptMap.entries())
      .map(([name, { total, good, poor }]) => ({
        name,
        totalAssets: total,
        goodHealth: good,
        needingRepair: poor,
        averageHealthPercentage:
          total > 0 ? Math.round((good / total) * 100) : 0,
      }))
      .sort((a, b) => b.averageHealthPercentage - a.averageHealthPercentage);
  }

  private async getGlobalDepartmentHealthBreakdown(
    siteIds: number[],
  ): Promise<DepartmentHealthData[]> {
    if (siteIds.length === 0) return [];

    const assets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      relations: ['department', 'healthStatus'],
    });

    if (assets.length === 0) return [];

    const healthStatuses = await this.healthStatusRepository.find();

    const goodHealthIds = new Set(
      healthStatuses
        .filter((h) =>
          ['excellent', 'good', 'operational'].some((k) =>
            h.name.toLowerCase().includes(k),
          ),
        )
        .map((h) => h.id),
    );

    const poorHealthIds = new Set(
      healthStatuses
        .filter((h) =>
          ['fair', 'poor', 'degraded', 'critical'].some((k) =>
            h.name.toLowerCase().includes(k),
          ),
        )
        .map((h) => h.id),
    );

    const deptMap = new Map<
      string,
      { total: number; good: number; poor: number }
    >();

    assets.forEach((asset) => {
      if (!asset.department?.name) return;
      const dept = asset.department.name;
      const existing = deptMap.get(dept) || { total: 0, good: 0, poor: 0 };
      existing.total++;
      if (asset.healthStatusId && goodHealthIds.has(asset.healthStatusId))
        existing.good++;
      if (asset.healthStatusId && poorHealthIds.has(asset.healthStatusId))
        existing.poor++;
      deptMap.set(dept, existing);
    });

    return Array.from(deptMap.entries())
      .map(([name, { total, good, poor }]) => ({
        name,
        totalAssets: total,
        goodHealth: good,
        needingRepair: poor,
        averageHealthPercentage:
          total > 0 ? Math.round((good / total) * 100) : 0,
      }))
      .sort((a, b) => b.averageHealthPercentage - a.averageHealthPercentage);
  }

  private async getTotalAssetsTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const allAssets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getGoodHealthTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const goodHealthIds = healthStatuses
      .filter((h) =>
        ['excellent', 'good', 'operational'].some((k) =>
          h.name.toLowerCase().includes(k),
        ),
      )
      .map((h) => h.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getNeedingRepairTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((k) =>
          h.name.toLowerCase().includes(k),
        ),
      )
      .map((h) => h.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getLostMissingTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const assetStates = await this.assetStateRepository.find({
      where: { siteId, isActive: true },
    });

    const lostMissingIds = assetStates
      .filter((s) => {
        const n = s.name.toLowerCase();
        return (
          n.includes('lost') ||
          n.includes('missing') ||
          n.includes('disposed') ||
          n.includes('decommissioned') ||
          n === 'lost/missing'
        );
      })
      .map((s) => s.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        assetStateId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getComplianceTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const complianceStatuses = await this.complianceStatusRepository.find({
      where: { siteId, isActive: true },
    });

    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((k) =>
          cs.name.toLowerCase().includes(k),
        ),
      )
      .map((cs) => cs.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId,
        isActive: true,
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getAssetUtilizationTrendData(
    siteId: number,
    days: number = 30,
  ): Promise<TrendDataPoint[]> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const allAssets = await this.assetRepository.find({
      where: { siteId, isActive: true, assignedToId: Not(IsNull()) },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(startDate);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }
    return result;
  }

  private async getSiteUtilization(siteId: number): Promise<SiteUtilization> {
    const site = await this.siteRepository.findOne({ where: { id: siteId } });

    if (!site) throw new NotFoundException('Site not found');

    const totalAssets = await this.assetRepository.count({
      where: { siteId, isActive: true },
    });

    const allAssets = await this.assetRepository.find({
      where: { siteId, isActive: true },
      relations: ['assetState'],
    });

    const inUseAssets = allAssets.filter(
      (a) => a.assetState?.name.toLowerCase() === 'in use',
    ).length;

    const workingAssets = allAssets.filter((asset) => {
      if (!asset.assetState) return true;
      const n = asset.assetState.name.toLowerCase();
      return (
        !n.includes('lost') &&
        !n.includes('missing') &&
        !n.includes('decommissioned') &&
        !n.includes('under repair') &&
        !n.includes('damaged')
      );
    }).length;

    const grossUtilizationPercentage =
      totalAssets > 0 ? Math.round((inUseAssets / totalAssets) * 100) : 0;

    const netUtilizationPercentage =
      workingAssets > 0 ? Math.round((inUseAssets / workingAssets) * 100) : 0;

    return {
      siteId,
      siteName: site.name,
      grossUtilizationPercentage,
      totalAssets,
      inUseAssets,
      netUtilizationPercentage,
      workingAssets,
    };
  }

  async getDefaultAssetStates(siteId: number): Promise<AssetState[]> {
    return this.assetStateRepository.find({
      where: { siteId, isDefault: true, isHidden: false, isActive: true },
      order: { name: 'ASC' },
    });
  }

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
    if (cached) return cached;

    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });
    if (!org) throw new NotFoundException('Organization not found');

    const sites = await this.siteRepository.find({ where: { organizationId } });
    const siteIds = sites.map((s) => s.id);

    const allAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      select: ['id'],
    });

    const assetIds = allAssets.map((a) => a.id);

    const [
      assetMetrics,
      siteUtilizations,
      lifecycleBreakdown,
      departmentHealth,
    ] = await Promise.all([
      this.calculateHealthMetrics(assetIds, siteIds),
      Promise.all(sites.map((site) => this.getSiteUtilization(site.id))),
      this.getGlobalLifecycleBreakdown(organizationId),
      this.getGlobalDepartmentHealthBreakdown(siteIds),
    ]);

    const categoryAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      relations: ['category'],
    });

    const categoryMap = new Map<string, number>();
    const categoryAssetIdsMap = new Map<string, number[]>();

    categoryAssets.forEach((asset) => {
      if (asset.category) {
        categoryMap.set(
          asset.category.name,
          (categoryMap.get(asset.category.name) || 0) + 1,
        );
        const existing = categoryAssetIdsMap.get(asset.category.name) || [];
        existing.push(asset.id);
        categoryAssetIdsMap.set(asset.category.name, existing);
      }
    });

    const allCategoryAssetIds = categoryAssets.map((a) => a.id);
    const issues =
      allCategoryAssetIds.length > 0
        ? await this.assetIssueRepository.find({
            where: { assetId: In(allCategoryAssetIds), isActive: true },
            select: ['assetId'],
          })
        : [];

    const issueCountMap = new Map<number, number>();
    issues.forEach((issue) => {
      issueCountMap.set(
        issue.assetId,
        (issueCountMap.get(issue.assetId) || 0) + 1,
      );
    });

    const topCategories = Array.from(categoryMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        percentage:
          categoryAssets.length > 0
            ? Math.round((count / categoryAssets.length) * 100)
            : 0,
        maintenanceIssues: (categoryAssetIdsMap.get(name) || []).reduce(
          (sum, id) => sum + (issueCountMap.get(id) || 0),
          0,
        ),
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
      departmentHealth,
      siteUtilization: siteUtilizations,
      lastUpdated: new Date(),
    };

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getSiteDashboard(
    userId: number,
    siteId: number,
  ): Promise<SiteDashboard> {
    await this.permissionService.checkUserRole(userId, siteId);

    const cacheKey = INSIGHT_CACHE_KEYS.SITE_DASHBOARD(siteId);
    const cached = await this.cacheService.get<SiteDashboard>(cacheKey);
    if (cached) return cached;

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });
    if (!site) throw new NotFoundException('Site not found');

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
      departmentHealth,
    ] = await Promise.all([
      this.calculateHealthMetrics(assetIds),
      this.getLifecycleBreakdown(siteId),
      this.getCategoryBreakdown(siteId),
      this.getSiteUtilization(siteId),
      this.getDepartmentHealthBreakdown(siteId),
    ]);

    const result: SiteDashboard = {
      siteId,
      siteName: site.name,
      organizationId: site.organizationId,
      organizationName: site.organization.name,
      assetMetrics,
      lifecycleBreakdown,
      topCategories: categoryBreakdown,
      departmentHealth,
      siteUtilization: [siteUtilization],
      lastUpdated: new Date(),
    };

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getTotalAssetsTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.TOTAL_ASSETS_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getTotalAssetsTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGoodHealthTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GOOD_HEALTH_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getGoodHealthTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getNeedingRepairTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.NEEDING_REPAIR_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getNeedingRepairTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getLostMissingTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.LOST_MISSING_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getLostMissingTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getComplianceTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.COMPLIANCE_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getComplianceTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getAssetUtilizationTrend(
    userId: number,
    siteId: number,
    startDate?: string,
    endDate?: string,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.ASSET_UTILIZATION_TREND(siteId, days);
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;
    const result = await this.getAssetUtilizationTrendData(siteId, days);
    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalTotalAssetsTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_TOTAL_ASSETS_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const allAssets = await this.assetRepository.find({
      where: { siteId: In(siteIds), isActive: true },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalGoodHealthTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_GOOD_HEALTH_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const goodHealthIds = healthStatuses
      .filter((h) =>
        ['excellent', 'good', 'operational'].some((k) =>
          h.name.toLowerCase().includes(k),
        ),
      )
      .map((h) => h.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        healthStatusId: In(goodHealthIds.length > 0 ? goodHealthIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalNeedingRepairTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_NEEDING_REPAIR_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const healthStatuses = await this.healthStatusRepository.find();
    const poorHealthIds = healthStatuses
      .filter((h) =>
        ['fair', 'poor', 'degraded', 'critical'].some((k) =>
          h.name.toLowerCase().includes(k),
        ),
      )
      .map((h) => h.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        healthStatusId: In(poorHealthIds.length > 0 ? poorHealthIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalLostMissingTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_LOST_MISSING_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const assetStates = await this.assetStateRepository.find({
      where: { siteId: In(siteIds), isActive: true },
    });

    const lostMissingIds = assetStates
      .filter((s) => {
        const n = s.name.toLowerCase();
        return (
          n.includes('lost') ||
          n.includes('missing') ||
          n.includes('disposed') ||
          n.includes('decommissioned') ||
          n === 'lost/missing'
        );
      })
      .map((s) => s.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        assetStateId: In(lostMissingIds.length > 0 ? lostMissingIds : [-1]),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalComplianceTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_COMPLIANCE_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const complianceStatuses = await this.complianceStatusRepository.find();
    const compliantStatusIds = complianceStatuses
      .filter((cs) =>
        ['compliant', 'approved', 'passed', 'conforming'].some((k) =>
          cs.name.toLowerCase().includes(k),
        ),
      )
      .map((cs) => cs.id);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        complianceStatusId: In(
          compliantStatusIds.length > 0 ? compliantStatusIds : [-1],
        ),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async getGlobalAssetUtilizationTrend(
    userId: number,
    organizationId: number,
    startDate?: string,
    endDate?: string,
  ) {
    const canAccess = await this.canAccessOrganization(userId, organizationId);
    if (!canAccess)
      throw new ForbiddenException(
        'You do not have access to this organization',
      );

    const sites = await this.siteRepository.find({ where: { organizationId } });
    if (sites.length === 0) return [];

    const days = this.parseDateRange(startDate, endDate);
    const cacheKey = INSIGHT_CACHE_KEYS.GLOBAL_ASSET_UTILIZATION_TREND(
      organizationId,
      days,
    );
    const cached = await this.cacheService.get<TrendDataPoint[]>(cacheKey);
    if (cached) return cached;

    const siteIds = sites.map((s) => s.id);
    const sd = new Date();
    sd.setDate(sd.getDate() - days);

    const allAssets = await this.assetRepository.find({
      where: {
        siteId: In(siteIds),
        isActive: true,
        assignedToId: Not(IsNull()),
      },
      order: { createdAt: 'ASC' },
    });

    const result: TrendDataPoint[] = [];
    for (let i = 0; i < days; i++) {
      const currentDate = new Date(sd);
      currentDate.setDate(currentDate.getDate() + i);
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);
      const dateStr = currentDate.toISOString().split('T')[0];
      const count = allAssets.filter((a) => a.createdAt <= nextDate).length;
      result.push({ date: dateStr, value: count, count });
    }

    await this.cacheService.set(cacheKey, result, 1800);
    return result;
  }

  async invalidateSiteInsightCaches(siteId: number): Promise<void> {
    await Promise.all([
      this.cacheService.del(INSIGHT_CACHE_KEYS.SITE_DASHBOARD(siteId)),
      this.cacheService.delPattern(`insight:trend:*:${siteId}:*`),
    ]);
  }

  async invalidateGlobalInsightCaches(organizationId: number): Promise<void> {
    await Promise.all([
      this.cacheService.del(
        INSIGHT_CACHE_KEYS.GLOBAL_DASHBOARD(organizationId),
      ),
      this.cacheService.delPattern(
        `insight:trend:global:*:${organizationId}:*`,
      ),
    ]);
  }
}
