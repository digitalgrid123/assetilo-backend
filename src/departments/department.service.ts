import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { createHash } from 'crypto';
import { Department } from '../global-attributes/entities/department.entity';
import { Site } from '../organization/entities/site.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue, IssueStatus } from '../asset/entities/asset-issue.entity';
import {
  AssetAuditLog,
  AuditActionType,
} from '../asset/entities/asset-audit-log.entity';
import { CacheService } from '../cache/cache.service';
import {
  DepartmentAssetIssuesResponse,
  DepartmentAssetsResponse,
  DepartmentAuditLogsResponse,
  DepartmentDetailResponse,
  DepartmentIssuesResponse,
  DepartmentSummary,
  DepartmentSummaryListResponse,
} from './types/department-response.types';

// ✅ Cache key constants
const DEPT_CACHE_KEYS = {
  DEPT_SUMMARY: (
    siteId: number,
    page?: number | string,
    limit?: number | string,
    searchHash?: string,
  ) =>
    `dept:summary:${siteId}:${page || '*'}:${limit || '*'}:${searchHash || '*'}`,
  DEPT_DETAILS: (deptId: number, siteId: number) =>
    `dept:${deptId}:site:${siteId}:details`,
  DEPT_ASSETS: (
    deptId: number,
    page?: number | string,
    limit?: number | string,
    searchHash?: string,
  ) =>
    `dept:${deptId}:assets:${page || '*'}:${limit || '*'}:${searchHash || '*'}`,
  DEPT_ASSET_AUDIT: (
    deptId: number,
    assetId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `dept:${deptId}:asset:${assetId}:audit:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  DEPT_ASSET_ISSUES: (
    deptId: number,
    assetId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `dept:${deptId}:asset:${assetId}:issues:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  DEPT_AUDIT: (
    deptId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `dept:${deptId}:audit:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  DEPT_ISSUES: (
    deptId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `dept:${deptId}:issues:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
};

@Injectable()
export class DepartmentService {
  constructor(
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(AssetIssue)
    private assetIssueRepository: Repository<AssetIssue>,
    @InjectRepository(AssetAuditLog)
    private auditLogRepository: Repository<AssetAuditLog>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    private cacheService: CacheService,
  ) {}

  // ✅ OPTIMIZED: Invalidate department caches
  private async invalidateDepartmentCaches(
    departmentId: number,
    siteId: number,
  ): Promise<void> {
    const promises = [
      this.cacheService.del(DEPT_CACHE_KEYS.DEPT_DETAILS(departmentId, siteId)),
      this.cacheService.delPattern(`dept:${departmentId}:assets:*`),
      this.cacheService.delPattern(`dept:${departmentId}:asset:*`),
      this.cacheService.delPattern(`dept:${departmentId}:audit:*`),
      this.cacheService.delPattern(`dept:${departmentId}:issues:*`),
      this.cacheService.delPattern(`dept:summary:${siteId}:*`),
    ];
    await Promise.all(promises);
  }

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

  private async canRead(userId: number, siteId: number): Promise<boolean> {
    await this.checkUserRole(userId, siteId);
    return true;
  }

  /**
   * Get all departments with summary analytics for a site
   */
  async getDepartmentsSummary(
    userId: number,
    siteId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
  ): Promise<DepartmentSummaryListResponse> {
    await this.canRead(userId, siteId);

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // ✅ OPTIMIZED: Generate cache key with search hash
    const searchHash = search
      ? createHash('md5').update(search).digest('hex')
      : 'none';
    const cacheKey = `dept:summary:${siteId}:${page}:${validLimit}:${searchHash}`;

    const cached =
      await this.cacheService.get<DepartmentSummaryListResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.departmentRepository
      .createQueryBuilder('department')
      .where('department.siteId = :siteId', { siteId })
      .andWhere('department.isActive = :isActive', { isActive: true });

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(department.name) LIKE LOWER(:search) OR LOWER(department.systemCode) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [departments, total] = await query
      .orderBy('department.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    // Enrich departments with analytics
    const summaryData = await Promise.all(
      departments.map((dept) => this.enrichDepartmentWithSummary(dept, siteId)),
    );

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentSummaryListResponse = {
      message: `Found ${total} department(s)`,
      departments: summaryData,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 10 minutes
    await this.cacheService.set(cacheKey, response, 600);

    return response;
  }

  /**
   * Get detailed analytics for a specific department
   */
  async getDepartmentDetails(
    userId: number,
    siteId: number,
    departmentId: number,
  ): Promise<DepartmentDetailResponse> {
    await this.canRead(userId, siteId);

    // ✅ OPTIMIZED: Check cache
    const cacheKey = DEPT_CACHE_KEYS.DEPT_DETAILS(departmentId, siteId);
    const cached =
      await this.cacheService.get<DepartmentDetailResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    // Get all assets for this department
    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      relations: ['healthStatus', 'complianceStatus', 'assetState'],
    });

    // Calculate analytics
    const totalAssets = assets.length;
    const totalValue = assets.reduce((sum, asset) => {
      const value =
        typeof asset.currentValue === 'string'
          ? parseFloat(asset.currentValue)
          : Number(asset.currentValue) || 0;
      return sum + value;
    }, 0);

    // Health status breakdown
    const healthStatusMap = new Map<
      string,
      { healthStatus: string; color: string | null; count: number }
    >();
    assets.forEach((asset) => {
      if (asset.healthStatus) {
        const key = asset.healthStatus.id.toString();
        const existing = healthStatusMap.get(key) || {
          healthStatus: asset.healthStatus.name,
          color: asset.healthStatus.color,
          count: 0,
        };
        existing.count += 1;
        healthStatusMap.set(key, existing);
      }
    });

    const healthStatusBreakdown = Array.from(healthStatusMap.values());

    // Compliance status breakdown
    const complianceStatusMap = new Map<
      string,
      { complianceStatus: string; count: number }
    >();
    assets.forEach((asset) => {
      if (asset.complianceStatus) {
        const key = asset.complianceStatus.id.toString();
        const existing = complianceStatusMap.get(key) || {
          complianceStatus: asset.complianceStatus.name,
          count: 0,
        };
        existing.count += 1;
        complianceStatusMap.set(key, existing);
      }
    });

    const complianceStatusBreakdown = Array.from(complianceStatusMap.values());

    // Asset state breakdown
    const assetStateMap = new Map<string, { state: string; count: number }>();
    assets.forEach((asset) => {
      if (asset.assetState) {
        const key = asset.assetState.id.toString();
        const existing = assetStateMap.get(key) || {
          state: asset.assetState.name,
          count: 0,
        };
        existing.count += 1;
        assetStateMap.set(key, existing);
      }
    });

    const assetsByState = Array.from(assetStateMap.values());

    // Get issues for assets in this department - if no assets, there are no issues
    let totalIssues: AssetIssue[] = [];
    if (assets.length > 0) {
      const assetIds = assets.map((a) => a.id);
      totalIssues = await this.assetIssueRepository.find({
        where: {
          assetId: In(assetIds),
          isActive: true,
        },
      });
    }

    const openIssues = totalIssues.filter(
      (issue) => issue.status !== IssueStatus.RESOLVED,
    ).length;

    const resolvedIssues = totalIssues.filter(
      (issue) => issue.status === IssueStatus.RESOLVED,
    ).length;

    const response: DepartmentDetailResponse = {
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
        description: department.description,
        siteId: department.siteId,
        organizationId: department.organizationId,
        createdAt: department.createdAt,
        updatedAt: department.updatedAt,
      },
      analytics: {
        totalAssets,
        totalValue,
        healthStatusBreakdown,
        complianceStatusBreakdown,
        openIssues,
        resolvedIssues,
        assetsByState,
      },
    };

    // ✅ Cache for 10 minutes
    await this.cacheService.set(cacheKey, response, 600);

    return response;
  }

  /**
   * Get all assets belonging to a department with pagination
   */
  async getDepartmentAssets(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
  ): Promise<DepartmentAssetsResponse> {
    await this.canRead(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // ✅ OPTIMIZED: Generate cache key with search hash
    const searchHash = search
      ? createHash('md5').update(search).digest('hex')
      : 'none';
    const cacheKey = `dept:${departmentId}:assets:${page}:${validLimit}:${searchHash}`;

    const cached =
      await this.cacheService.get<DepartmentAssetsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .leftJoinAndSelect('asset.assetState', 'assetState')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.assignedTo', 'assignedTo')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .where('asset.departmentId = :departmentId', { departmentId })
      .andWhere('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true });

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(asset.name) LIKE LOWER(:search) OR LOWER(asset.assetTagId) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [assets, total] = await query
      .orderBy('asset.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    // Format response to remove redundant ID fields
    const formattedAssets = assets.map((asset) =>
      this.formatAssetResponse(asset),
    );

    const response: DepartmentAssetsResponse = {
      message: `Found ${total} asset(s) in department`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      assets: formattedAssets,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 5 minutes
    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  /**
   * Helper: Enrich department with summary data
   * ✅ FIXED: Now correctly counts assets by status type (not just tracking unique statuses)
   */
  private async enrichDepartmentWithSummary(
    department: Department,
    siteId: number,
  ): Promise<DepartmentSummary> {
    // Get all assets in this department
    const assets = await this.assetRepository.find({
      where: { departmentId: department.id, siteId, isActive: true },
      relations: ['healthStatus', 'complianceStatus'],
    });

    const totalAssets = assets.length;
    const totalValue = assets.reduce((sum, asset) => {
      const value =
        typeof asset.currentValue === 'string'
          ? parseFloat(asset.currentValue)
          : Number(asset.currentValue) || 0;
      return sum + value;
    }, 0);

    // Get the MOST COMMON health status (by count, not just first one)
    const healthStatusCountMap = new Map<
      number,
      { name: string; color: string | null; count: number }
    >();
    assets.forEach((asset) => {
      if (asset.healthStatus) {
        const key = asset.healthStatus.id;
        const existing = healthStatusCountMap.get(key) || {
          name: asset.healthStatus.name,
          color: asset.healthStatus.color,
          count: 0,
        };
        existing.count += 1;
        healthStatusCountMap.set(key, existing);
      }
    });

    // Find the status with the highest count
    let healthStatus: { name: string; color: string | null } | null = null;
    if (healthStatusCountMap.size > 0) {
      const mostCommon = Array.from(healthStatusCountMap.values()).reduce(
        (prev, current) => (prev.count > current.count ? prev : current),
      );
      healthStatus = { name: mostCommon.name, color: mostCommon.color };
    }

    // Get the MOST COMMON compliance status (by count, not just first one)
    const complianceStatusCountMap = new Map<
      number,
      { name: string; description: string | null; count: number }
    >();
    assets.forEach((asset) => {
      if (asset.complianceStatus) {
        const key = asset.complianceStatus.id;
        const existing = complianceStatusCountMap.get(key) || {
          name: asset.complianceStatus.name,
          description: asset.complianceStatus.description,
          count: 0,
        };
        existing.count += 1;
        complianceStatusCountMap.set(key, existing);
      }
    });

    // Find the status with the highest count
    let complianceStatus: { name: string; description: string | null } | null =
      null;
    if (complianceStatusCountMap.size > 0) {
      const mostCommon = Array.from(complianceStatusCountMap.values()).reduce(
        (prev, current) => (prev.count > current.count ? prev : current),
      );
      complianceStatus = {
        name: mostCommon.name,
        description: mostCommon.description,
      };
    }

    // Get open issues - if no assets, there are no issues
    let openIssues = 0;
    if (assets.length > 0) {
      const assetIds = assets.map((a) => a.id);
      openIssues = await this.assetIssueRepository.count({
        where: {
          assetId: In(assetIds),
          isActive: true,
          status: IssueStatus.REPORTED,
        },
      });
    }

    return {
      id: department.id,
      name: department.name,
      systemCode: department.systemCode,
      healthStatus,
      totalAssets,
      totalValue,
      complianceStatus,
      openIssues,
      createdAt: department.createdAt,
      updatedAt: department.updatedAt,
    };
  }

  /**
   * Helper: Format asset response (same logic as AssetService)
   */
  private formatAssetResponse(asset: Asset): Partial<Asset> {
    const formatted: Record<string, any> = { ...asset };

    if (formatted.location !== null && formatted.location !== undefined) {
      delete formatted.locationId;
    } else {
      delete formatted.location;
    }

    if (
      formatted.complianceStatus !== null &&
      formatted.complianceStatus !== undefined
    ) {
      delete formatted.complianceStatusId;
    } else {
      delete formatted.complianceStatus;
    }

    if (
      formatted.healthStatus !== null &&
      formatted.healthStatus !== undefined
    ) {
      delete formatted.healthStatusId;
    } else {
      delete formatted.healthStatus;
    }

    if (formatted.assetState !== null && formatted.assetState !== undefined) {
      delete formatted.assetStateId;
    } else {
      delete formatted.assetState;
    }

    if (formatted.criticality !== null && formatted.criticality !== undefined) {
      delete formatted.criticalityId;
    } else {
      delete formatted.criticality;
    }

    if (formatted.category !== null && formatted.category !== undefined) {
      delete formatted.categoryId;
    } else {
      delete formatted.category;
    }

    if (formatted.department !== null && formatted.department !== undefined) {
      delete formatted.departmentId;
    } else {
      delete formatted.department;
    }

    if (formatted.assignedTo !== null && formatted.assignedTo !== undefined) {
      delete formatted.assignedToId;
    } else {
      delete formatted.assignedTo;
    }

    if (
      formatted.maintainedBy !== null &&
      formatted.maintainedBy !== undefined
    ) {
      delete formatted.maintainedById;
    } else {
      delete formatted.maintainedBy;
    }

    delete formatted.siteId;
    delete formatted.organizationId;

    return formatted;
  }

  async getDepartmentAssetAuditLogs(
    userId: number,
    siteId: number,
    departmentId: number,
    assetId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    actionType?: AuditActionType,
  ): Promise<DepartmentAuditLogsResponse> {
    await this.canRead(userId, siteId);

    // Verify department exists
    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    // Verify asset exists and belongs to this department
    const asset = await this.assetRepository.findOne({
      where: {
        id: assetId,
        departmentId,
        siteId,
        isActive: true,
      },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found in this department');
    }

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // ✅ OPTIMIZED: Generate cache key with filter hash
    const filterHash = createHash('md5')
      .update([search || '', actionType || ''].join(':'))
      .digest('hex');
    const cacheKey = `dept:${departmentId}:asset:${assetId}:audit:${page}:${validLimit}:${filterHash}`;

    const cached =
      await this.cacheService.get<DepartmentAuditLogsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.asset', 'asset')
      .where('log.assetId = :assetId', { assetId });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [logs, total] = await query
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentAuditLogsResponse = {
      message: `Found ${total} audit log(s) for asset`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      logs: logs.map((log) => ({
        id: log.id,
        date: log.createdAt,
        assetId: log.assetId,
        assetName: log.asset?.name || '',
        user: {
          id: log.user.id,
          name: log.user.name || '',
          email: log.user.email,
          profilePicture: log.user.profilePicture || null,
        },
        actionType: log.actionType,
        description: log.description || '',
        oldValue: log.oldValue,
        newValue: log.newValue,
      })),
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 5 minutes
    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  /**
   * Get all issues for a specific asset in a department
   */
  async getDepartmentAssetIssues(
    userId: number,
    siteId: number,
    departmentId: number,
    assetId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    status?: IssueStatus,
  ): Promise<DepartmentAssetIssuesResponse> {
    await this.canRead(userId, siteId);

    // Verify department exists
    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    // Verify asset exists and belongs to this department
    const asset = await this.assetRepository.findOne({
      where: {
        id: assetId,
        departmentId,
        siteId,
        isActive: true,
      },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found in this department');
    }

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // ✅ OPTIMIZED: Generate cache key with filter hash
    const filterHash = createHash('md5')
      .update([search || '', status || ''].join(':'))
      .digest('hex');
    const cacheKey = `dept:${departmentId}:asset:${assetId}:issues:${page}:${validLimit}:${filterHash}`;

    const cached =
      await this.cacheService.get<DepartmentAssetIssuesResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.assetIssueRepository
      .createQueryBuilder('issue')
      .leftJoinAndSelect('issue.asset', 'asset')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .leftJoinAndSelect('issue.reporter', 'reporter')
      .where('issue.assetId = :assetId', { assetId })
      .andWhere('issue.isActive = :isActive', { isActive: true });

    if (status) {
      query = query.andWhere('issue.status = :status', { status });
    }

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(issue.name) LIKE LOWER(:search) OR ' +
          'LOWER(issue.description) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [issues, total] = await query
      .orderBy('issue.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentAssetIssuesResponse = {
      message: `Found ${total} issue(s) for asset`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      asset: {
        id: asset.id,
        name: asset.name,
        assetTagId: asset.assetTagId || null,
      },
      issues: issues.map((issue) => ({
        id: issue.id,
        name: issue.name,
        description: issue.description,
        imagePaths: issue.imagePaths || [],
        reportedDate: issue.reportedDate,
        status: issue.status,
        asset: {
          id: issue.asset.id,
          name: issue.asset.name,
          assetTagId: issue.asset.assetTagId || null,
          criticality: issue.asset.criticality,
          location: issue.asset.location,
          maintainedBy: issue.asset.maintainedBy
            ? {
                id: issue.asset.maintainedBy.id,
                name: issue.asset.maintainedBy.name || '',
                email: issue.asset.maintainedBy.email,
                profilePicture: issue.asset.maintainedBy.profilePicture || null,
              }
            : null,
        },
        reporter: issue.reporter
          ? {
              id: issue.reporter.id,
              name: issue.reporter.name || '',
              email: issue.reporter.email,
              profilePicture: issue.reporter.profilePicture || null,
            }
          : null,
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
      })),
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 5 minutes
    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getDepartmentAuditLogs(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    actionType?: AuditActionType,
  ): Promise<DepartmentAuditLogsResponse> {
    await this.canRead(userId, siteId);

    // Verify department exists
    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // Get all asset IDs in this department
    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      select: ['id'],
    });

    const assetIds = assets.map((a) => a.id);

    // If no assets in department, return empty results
    if (assetIds.length === 0) {
      return {
        message: 'No assets found in this department',
        department: {
          id: department.id,
          name: department.name,
          systemCode: department.systemCode,
        },
        logs: [],
        pagination: {
          page,
          limit: validLimit,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    // ✅ OPTIMIZED: Generate cache key with filter hash
    const filterHash = createHash('md5')
      .update([search || '', actionType || ''].join(':'))
      .digest('hex');
    const cacheKey = `dept:${departmentId}:audit:${page}:${validLimit}:${filterHash}`;

    const cached =
      await this.cacheService.get<DepartmentAuditLogsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.asset', 'asset')
      .where('log.assetId IN (:...assetIds)', { assetIds });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [logs, total] = await query
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentAuditLogsResponse = {
      message: `Found ${total} audit log(s) in department`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      logs: logs.map((log) => ({
        id: log.id,
        date: log.createdAt,
        assetId: log.assetId,
        assetName: log.asset?.name || '',
        user: {
          id: log.user.id,
          name: log.user.name || '',
          email: log.user.email,
          profilePicture: log.user.profilePicture || null,
        },
        actionType: log.actionType,
        description: log.description || '',
        oldValue: log.oldValue,
        newValue: log.newValue,
      })),
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 5 minutes
    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  /**
   * Get all issues for all assets in a department
   */
  async getDepartmentIssues(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    status?: IssueStatus,
  ): Promise<DepartmentIssuesResponse> {
    await this.canRead(userId, siteId);

    // Verify department exists
    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    // Get all asset IDs in this department
    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      select: ['id'],
    });

    const assetIds = assets.map((a) => a.id);

    // If no assets in department, return empty results
    if (assetIds.length === 0) {
      return {
        message: 'No assets found in this department',
        department: {
          id: department.id,
          name: department.name,
          systemCode: department.systemCode,
        },
        issues: [],
        pagination: {
          page,
          limit: validLimit,
          total: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    // ✅ OPTIMIZED: Generate cache key with filter hash
    const filterHash = createHash('md5')
      .update([search || '', status || ''].join(':'))
      .digest('hex');
    const cacheKey = `dept:${departmentId}:issues:${page}:${validLimit}:${filterHash}`;

    const cached =
      await this.cacheService.get<DepartmentIssuesResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.assetIssueRepository
      .createQueryBuilder('issue')
      .leftJoinAndSelect('issue.asset', 'asset')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .leftJoinAndSelect('issue.reporter', 'reporter')
      .where('issue.assetId IN (:...assetIds)', { assetIds })
      .andWhere('issue.isActive = :isActive', { isActive: true });

    if (status) {
      query = query.andWhere('issue.status = :status', { status });
    }

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(issue.name) LIKE LOWER(:search) OR ' +
          'LOWER(issue.description) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    // ✅ ORDER BY createdAt DESC to show latest first
    const [issues, total] = await query
      .orderBy('issue.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentIssuesResponse = {
      message: `Found ${total} issue(s) in department`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      issues: issues.map((issue) => ({
        id: issue.id,
        name: issue.name,
        description: issue.description,
        imagePaths: issue.imagePaths || [],
        reportedDate: issue.reportedDate,
        status: issue.status,
        asset: {
          id: issue.asset.id,
          name: issue.asset.name,
          assetTagId: issue.asset.assetTagId || null,
          criticality: issue.asset.criticality,
          location: issue.asset.location,
          maintainedBy: issue.asset.maintainedBy
            ? {
                id: issue.asset.maintainedBy.id,
                name: issue.asset.maintainedBy.name || '',
                email: issue.asset.maintainedBy.email,
                profilePicture: issue.asset.maintainedBy.profilePicture || null,
              }
            : null,
        },
        reporter: issue.reporter
          ? {
              id: issue.reporter.id,
              name: issue.reporter.name || '',
              email: issue.reporter.email,
              profilePicture: issue.reporter.profilePicture || null,
            }
          : null,
        createdAt: issue.createdAt,
        updatedAt: issue.updatedAt,
      })),
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    // ✅ Cache for 5 minutes
    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }
}
