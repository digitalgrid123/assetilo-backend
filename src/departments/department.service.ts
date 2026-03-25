import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { createHash } from 'crypto';
import { Department } from '../global-attributes/entities/department.entity';
import { Site } from '../organization/entities/site.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue, IssueStatus } from '../asset/entities/asset-issue.entity';
import {
  AssetAuditLog,
  AuditActionType,
} from '../asset/entities/asset-audit-log.entity';
import { CacheService } from '../cache/cache.service';
import { PAGINATION } from '../shared/constants/app.constant';
import {
  DepartmentAssetIssuesResponse,
  DepartmentAssetsResponse,
  DepartmentAuditLogsResponse,
  DepartmentDetailResponse,
  DepartmentIssuesResponse,
  DepartmentSummary,
  DepartmentSummaryListResponse,
} from './types/department-response.types';
import { PermissionService } from '../shared/services/permission.service';

const DEPT_CACHE_KEYS = {
  DEPT_SUMMARY: (
    siteId: number,
    page: number,
    limit: number,
    searchHash: string,
  ) => `dept:summary:${siteId}:${page}:${limit}:${searchHash}`,

  DEPT_DETAILS: (deptId: number, siteId: number) =>
    `dept:${deptId}:site:${siteId}:details`,

  DEPT_ASSETS: (
    deptId: number,
    page: number,
    limit: number,
    searchHash: string,
  ) => `dept:${deptId}:assets:${page}:${limit}:${searchHash}`,

  DEPT_ASSET_AUDIT: (
    deptId: number,
    assetId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `dept:${deptId}:asset:${assetId}:audit:${page}:${limit}:${filterHash}`,

  DEPT_ASSET_ISSUES: (
    deptId: number,
    assetId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `dept:${deptId}:asset:${assetId}:issues:${page}:${limit}:${filterHash}`,

  DEPT_AUDIT: (
    deptId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `dept:${deptId}:audit:${page}:${limit}:${filterHash}`,

  DEPT_ISSUES: (
    deptId: number,
    page: number,
    limit: number,
    filterHash: string,
  ) => `dept:${deptId}:issues:${page}:${limit}:${filterHash}`,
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
    private permissionService: PermissionService,
  ) {}

  async invalidateDepartmentCaches(
    departmentId: number,
    siteId: number,
  ): Promise<void> {
    await Promise.all([
      this.cacheService.del(DEPT_CACHE_KEYS.DEPT_DETAILS(departmentId, siteId)),
      this.cacheService.delPattern(`dept:${departmentId}:assets:*`),
      this.cacheService.delPattern(`dept:${departmentId}:asset:*`),
      this.cacheService.delPattern(`dept:${departmentId}:audit:*`),
      this.cacheService.delPattern(`dept:${departmentId}:issues:*`),
      this.cacheService.delPattern(`dept:summary:${siteId}:*`),
    ]);
  }

  async getDepartmentsSummary(
    userId: number,
    siteId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
  ): Promise<DepartmentSummaryListResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const searchHash = search
      ? createHash('md5').update(search).digest('hex')
      : 'none';
    const cacheKey = DEPT_CACHE_KEYS.DEPT_SUMMARY(
      siteId,
      page,
      validLimit,
      searchHash,
    );

    const cached =
      await this.cacheService.get<DepartmentSummaryListResponse>(cacheKey);
    if (cached) return cached;

    const skip = (page - 1) * validLimit;

    let deptQuery = this.departmentRepository
      .createQueryBuilder('department')
      .where('department.siteId = :siteId', { siteId })
      .andWhere('department.isActive = :isActive', { isActive: true });

    if (search?.trim()) {
      deptQuery = deptQuery.andWhere(
        '(LOWER(department.name) LIKE LOWER(:search) OR LOWER(department.systemCode) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    const [departments, total] = await deptQuery
      .orderBy('department.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const departmentIds = departments.map((d) => d.id);
    const allAssets =
      departmentIds.length > 0
        ? await this.assetRepository.find({
            where: { departmentId: In(departmentIds), siteId, isActive: true },
            relations: ['healthStatus', 'complianceStatus'],
          })
        : [];

    const assetIds = allAssets.map((a) => a.id);
    const openIssueCounts = new Map<number, number>();

    if (assetIds.length > 0) {
      const issueCounts = await this.assetIssueRepository
        .createQueryBuilder('issue')
        .select('issue.assetId', 'assetId')
        .addSelect('COUNT(issue.id)', 'cnt')
        .where('issue.assetId IN (:...assetIds)', { assetIds })
        .andWhere('issue.isActive = :isActive', { isActive: true })
        .andWhere('issue.status = :status', {
          status: IssueStatus.REPORTED as string,
        })
        .groupBy('issue.assetId')
        .getRawMany<{ assetId: number; cnt: string }>();

      const assetToDept = new Map<number, number>(
        allAssets
          .filter(
            (a): a is typeof a & { departmentId: number } =>
              a.departmentId !== null,
          )
          .map((a) => [a.id, a.departmentId]),
      );
      for (const row of issueCounts) {
        const deptId = assetToDept.get(Number(row.assetId));
        if (deptId !== undefined) {
          openIssueCounts.set(
            deptId,
            (openIssueCounts.get(deptId) ?? 0) + Number(row.cnt),
          );
        }
      }
    }

    const assetsByDept = new Map<number, typeof allAssets>();
    for (const asset of allAssets) {
      if (asset.departmentId === null) continue;
      const list = assetsByDept.get(asset.departmentId) ?? [];
      list.push(asset);
      assetsByDept.set(asset.departmentId, list);
    }

    const summaryData: DepartmentSummary[] = departments.map((dept) => {
      const assets = assetsByDept.get(dept.id) ?? [];

      const totalAssets = assets.length;
      const totalValue = assets.reduce((sum, a) => {
        const v =
          typeof a.currentValue === 'string'
            ? parseFloat(a.currentValue)
            : Number(a.currentValue) || 0;
        return sum + v;
      }, 0);

      const healthMap = new Map<
        number,
        { name: string; color: string | null; count: number }
      >();
      for (const a of assets) {
        if (a.healthStatus) {
          const entry = healthMap.get(a.healthStatus.id) ?? {
            name: a.healthStatus.name,
            color: a.healthStatus.color,
            count: 0,
          };
          entry.count += 1;
          healthMap.set(a.healthStatus.id, entry);
        }
      }
      const healthStatus =
        healthMap.size > 0
          ? (() => {
              const best = Array.from(healthMap.values()).reduce((p, c) =>
                c.count > p.count ? c : p,
              );
              return { name: best.name, color: best.color };
            })()
          : null;

      const compMap = new Map<
        number,
        { name: string; description: string | null; count: number }
      >();
      for (const a of assets) {
        if (a.complianceStatus) {
          const entry = compMap.get(a.complianceStatus.id) ?? {
            name: a.complianceStatus.name,
            description: a.complianceStatus.description,
            count: 0,
          };
          entry.count += 1;
          compMap.set(a.complianceStatus.id, entry);
        }
      }
      const complianceStatus =
        compMap.size > 0
          ? (() => {
              const best = Array.from(compMap.values()).reduce((p, c) =>
                c.count > p.count ? c : p,
              );
              return { name: best.name, description: best.description };
            })()
          : null;

      return {
        id: dept.id,
        name: dept.name,
        systemCode: dept.systemCode,
        healthStatus,
        totalAssets,
        totalValue,
        complianceStatus,
        openIssues: openIssueCounts.get(dept.id) ?? 0,
        createdAt: dept.createdAt,
        updatedAt: dept.updatedAt,
      };
    });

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

    await this.cacheService.set(cacheKey, response, 600);
    return response;
  }

  async getDepartmentDetails(
    userId: number,
    siteId: number,
    departmentId: number,
  ): Promise<DepartmentDetailResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const cacheKey = DEPT_CACHE_KEYS.DEPT_DETAILS(departmentId, siteId);
    const cached =
      await this.cacheService.get<DepartmentDetailResponse>(cacheKey);
    if (cached) return cached;

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      relations: ['healthStatus', 'complianceStatus', 'assetState'],
      select: [
        'id',
        'currentValue',
        'healthStatusId',
        'complianceStatusId',
        'assetStateId',
      ],
    });

    const totalAssets = assets.length;
    const totalValue = assets.reduce((sum, a) => {
      const v =
        typeof a.currentValue === 'string'
          ? parseFloat(a.currentValue)
          : Number(a.currentValue) || 0;
      return sum + v;
    }, 0);

    const healthMap = new Map<
      string,
      { healthStatus: string; color: string | null; count: number }
    >();
    for (const a of assets) {
      if (a.healthStatus) {
        const key = String(a.healthStatus.id);
        const entry = healthMap.get(key) ?? {
          healthStatus: a.healthStatus.name,
          color: a.healthStatus.color,
          count: 0,
        };
        entry.count += 1;
        healthMap.set(key, entry);
      }
    }

    const compMap = new Map<
      string,
      { complianceStatus: string; count: number }
    >();
    for (const a of assets) {
      if (a.complianceStatus) {
        const key = String(a.complianceStatus.id);
        const entry = compMap.get(key) ?? {
          complianceStatus: a.complianceStatus.name,
          count: 0,
        };
        entry.count += 1;
        compMap.set(key, entry);
      }
    }

    const stateMap = new Map<string, { state: string; count: number }>();
    for (const a of assets) {
      if (a.assetState) {
        const key = String(a.assetState.id);
        const entry = stateMap.get(key) ?? {
          state: a.assetState.name,
          count: 0,
        };
        entry.count += 1;
        stateMap.set(key, entry);
      }
    }

    let openIssues = 0;
    let resolvedIssues = 0;
    if (assets.length > 0) {
      const assetIds = assets.map((a) => a.id);
      const counts = await this.assetIssueRepository
        .createQueryBuilder('issue')
        .select('issue.status', 'status')
        .addSelect('COUNT(issue.id)', 'cnt')
        .where('issue.assetId IN (:...assetIds)', { assetIds })
        .andWhere('issue.isActive = :isActive', { isActive: true })
        .groupBy('issue.status')
        .getRawMany<{ status: string; cnt: string }>();

      for (const row of counts) {
        if (row.status === (IssueStatus.RESOLVED as string)) {
          resolvedIssues = Number(row.cnt);
        } else {
          openIssues += Number(row.cnt);
        }
      }
    }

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
        healthStatusBreakdown: Array.from(healthMap.values()),
        complianceStatusBreakdown: Array.from(compMap.values()),
        openIssues,
        resolvedIssues,
        assetsByState: Array.from(stateMap.values()),
      },
    };

    await this.cacheService.set(cacheKey, response, 600);
    return response;
  }

  async getDepartmentAssets(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
  ): Promise<DepartmentAssetsResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });
    if (!department) throw new NotFoundException('Department not found');

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const searchHash = search
      ? createHash('md5').update(search).digest('hex')
      : 'none';
    const cacheKey = DEPT_CACHE_KEYS.DEPT_ASSETS(
      departmentId,
      page,
      validLimit,
      searchHash,
    );

    const cached =
      await this.cacheService.get<DepartmentAssetsResponse>(cacheKey);
    if (cached) return cached;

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

    if (search?.trim()) {
      query = query.andWhere(
        '(LOWER(asset.name) LIKE LOWER(:search) OR LOWER(asset.assetTagId) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    const [assets, total] = await query
      .orderBy('asset.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response: DepartmentAssetsResponse = {
      message: `Found ${total} asset(s) in department`,
      department: {
        id: department.id,
        name: department.name,
        systemCode: department.systemCode,
      },
      assets: assets.map((a) => this.formatAssetResponse(a)),
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);
    return response;
  }

  async getDepartmentAssetAuditLogs(
    userId: number,
    siteId: number,
    departmentId: number,
    assetId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
    actionType?: AuditActionType,
  ): Promise<DepartmentAuditLogsResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });
    if (!department) throw new NotFoundException('Department not found');

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, departmentId, siteId, isActive: true },
    });
    if (!asset)
      throw new NotFoundException('Asset not found in this department');

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const filterHash = createHash('md5')
      .update([search ?? '', actionType ?? ''].join(':'))
      .digest('hex');
    const cacheKey = DEPT_CACHE_KEYS.DEPT_ASSET_AUDIT(
      departmentId,
      assetId,
      page,
      validLimit,
      filterHash,
    );

    const cached =
      await this.cacheService.get<DepartmentAuditLogsResponse>(cacheKey);
    if (cached) return cached;

    const skip = (page - 1) * validLimit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.asset', 'asset')
      .where('log.assetId = :assetId', { assetId });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search?.trim()) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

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
        assetName: log.asset?.name ?? '',

        user: log.user
          ? {
              id: log.user.id,
              name: log.user.name ?? '',
              email: log.user.email,
              profilePicture: log.user.profilePicture ?? null,
            }
          : null,
        actionType: log.actionType,
        description: log.description ?? '',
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

    await this.cacheService.set(cacheKey, response, 300);
    return response;
  }

  async getDepartmentAssetIssues(
    userId: number,
    siteId: number,
    departmentId: number,
    assetId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
    status?: IssueStatus,
  ): Promise<DepartmentAssetIssuesResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });
    if (!department) throw new NotFoundException('Department not found');

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, departmentId, siteId, isActive: true },
    });
    if (!asset)
      throw new NotFoundException('Asset not found in this department');

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const filterHash = createHash('md5')
      .update([search ?? '', status ?? ''].join(':'))
      .digest('hex');
    const cacheKey = DEPT_CACHE_KEYS.DEPT_ASSET_ISSUES(
      departmentId,
      assetId,
      page,
      validLimit,
      filterHash,
    );

    const cached =
      await this.cacheService.get<DepartmentAssetIssuesResponse>(cacheKey);
    if (cached) return cached;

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

    if (search?.trim()) {
      query = query.andWhere(
        '(LOWER(issue.name) LIKE LOWER(:search) OR LOWER(issue.description) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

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
        assetTagId: asset.assetTagId ?? null,
      },
      issues: issues.map((issue) => ({
        id: issue.id,
        name: issue.name,
        description: issue.description,
        imagePaths: issue.imagePaths ?? [],
        reportedDate: issue.reportedDate,
        status: issue.status,
        asset: {
          id: issue.asset.id,
          name: issue.asset.name,
          assetTagId: issue.asset.assetTagId ?? null,
          criticality: issue.asset.criticality,
          location: issue.asset.location,
          maintainedBy: issue.asset.maintainedBy
            ? {
                id: issue.asset.maintainedBy.id,
                name: issue.asset.maintainedBy.name ?? '',
                email: issue.asset.maintainedBy.email,
                profilePicture: issue.asset.maintainedBy.profilePicture ?? null,
              }
            : null,
        },
        reporter: issue.reporter
          ? {
              id: issue.reporter.id,
              name: issue.reporter.name ?? '',
              email: issue.reporter.email,
              profilePicture: issue.reporter.profilePicture ?? null,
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

    await this.cacheService.set(cacheKey, response, 300);
    return response;
  }

  async getDepartmentAuditLogs(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
    actionType?: AuditActionType,
  ): Promise<DepartmentAuditLogsResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });
    if (!department) throw new NotFoundException('Department not found');

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      select: ['id'],
    });
    const assetIds = assets.map((a) => a.id);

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

    const filterHash = createHash('md5')
      .update([search ?? '', actionType ?? ''].join(':'))
      .digest('hex');
    const cacheKey = DEPT_CACHE_KEYS.DEPT_AUDIT(
      departmentId,
      page,
      validLimit,
      filterHash,
    );

    const cached =
      await this.cacheService.get<DepartmentAuditLogsResponse>(cacheKey);
    if (cached) return cached;

    const skip = (page - 1) * validLimit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.asset', 'asset')
      .where('log.assetId IN (:...assetIds)', { assetIds });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search?.trim()) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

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
        assetName: log.asset?.name ?? '',

        user: log.user
          ? {
              id: log.user.id,
              name: log.user.name ?? '',
              email: log.user.email,
              profilePicture: log.user.profilePicture ?? null,
            }
          : null,
        actionType: log.actionType,
        description: log.description ?? '',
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

    await this.cacheService.set(cacheKey, response, 300);
    return response;
  }

  async getDepartmentIssues(
    userId: number,
    siteId: number,
    departmentId: number,
    page: number = PAGINATION.DEFAULT_PAGE,
    limit: number = PAGINATION.DEFAULT_LIMIT,
    search?: string,
    status?: IssueStatus,
  ): Promise<DepartmentIssuesResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId, isActive: true },
    });
    if (!department) throw new NotFoundException('Department not found');

    if (page < PAGINATION.MIN_PAGE) {
      throw new BadRequestException(
        `Page must be greater than ${PAGINATION.MIN_PAGE - 1}`,
      );
    }

    const validLimit = Math.min(
      limit || PAGINATION.DEFAULT_LIMIT,
      PAGINATION.MAX_LIMIT,
    );

    const assets = await this.assetRepository.find({
      where: { departmentId, siteId, isActive: true },
      select: ['id'],
    });
    const assetIds = assets.map((a) => a.id);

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

    const filterHash = createHash('md5')
      .update([search ?? '', status ?? ''].join(':'))
      .digest('hex');
    const cacheKey = DEPT_CACHE_KEYS.DEPT_ISSUES(
      departmentId,
      page,
      validLimit,
      filterHash,
    );

    const cached =
      await this.cacheService.get<DepartmentIssuesResponse>(cacheKey);
    if (cached) return cached;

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

    if (search?.trim()) {
      query = query.andWhere(
        '(LOWER(issue.name) LIKE LOWER(:search) OR ' +
          'LOWER(issue.description) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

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
        imagePaths: issue.imagePaths ?? [],
        reportedDate: issue.reportedDate,
        status: issue.status,
        asset: {
          id: issue.asset.id,
          name: issue.asset.name,
          assetTagId: issue.asset.assetTagId ?? null,
          criticality: issue.asset.criticality,
          location: issue.asset.location,
          maintainedBy: issue.asset.maintainedBy
            ? {
                id: issue.asset.maintainedBy.id,
                name: issue.asset.maintainedBy.name ?? '',
                email: issue.asset.maintainedBy.email,
                profilePicture: issue.asset.maintainedBy.profilePicture ?? null,
              }
            : null,
        },
        reporter: issue.reporter
          ? {
              id: issue.reporter.id,
              name: issue.reporter.name ?? '',
              email: issue.reporter.email,
              profilePicture: issue.reporter.profilePicture ?? null,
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

    await this.cacheService.set(cacheKey, response, 300);
    return response;
  }

  private formatAssetResponse(asset: Asset): Partial<Asset> {
    const formatted: Record<string, any> = { ...asset };

    const relationPairs: [string, string][] = [
      ['location', 'locationId'],
      ['complianceStatus', 'complianceStatusId'],
      ['healthStatus', 'healthStatusId'],
      ['assetState', 'assetStateId'],
      ['criticality', 'criticalityId'],
      ['category', 'categoryId'],
      ['department', 'departmentId'],
      ['assignedTo', 'assignedToId'],
      ['maintainedBy', 'maintainedById'],
    ];

    for (const [relation, fk] of relationPairs) {
      if (formatted[relation] != null) {
        delete formatted[fk];
      } else {
        delete formatted[relation];
      }
    }

    delete formatted.siteId;
    delete formatted.organizationId;

    return formatted;
  }
}
