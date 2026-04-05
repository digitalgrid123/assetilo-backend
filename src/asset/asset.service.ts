import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash } from 'crypto';
import { Asset, MaintenanceScheduleFrequency } from './entities/asset.entity';
import { AssetUpdate } from './entities/asset-update.entity';
import {
  AssetAuditLog,
  AuditActionType,
} from './entities/asset-audit-log.entity';
import { AssetDocument } from './entities/asset-document.entity';
import { Site } from '../organization/entities/site.entity';
import {
  SiteMember,
  SiteMemberRole,
} from '../organization/entities/site-member.entity';
import { User } from '../auth/entities/user.entity';
import { CreateAssetDto } from './dto/create-asset.dto';
import { AssetFilterDto } from './dto/asset-filter.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import {
  MaintenanceScheduleDto,
  UpdateFailureProbabilityDto,
  UpdateMaintenanceDto,
} from './dto/maintenance.dto';
import {
  CreateAssetDocumentDto,
  UpdateHealthStatusDto,
  UpdateAssetStateDto,
  UpdateAssignedToDto,
  UpdateComplianceStatusDto,
  UpdateCriticalityDto,
  UpdateMaintainedByDto,
} from './dto/asset-document.dto';
import { CreateAssetUpdateDto } from './dto/asset-update.dto';
import { AssetIssue, IssueStatus } from './entities/asset-issue.entity';
import {
  AssetIssueFilterDto,
  CreateAssetIssueDto,
  UpdateAssetIssueDto,
} from './dto/asset-issue.dto';
import { CacheService } from '../cache/cache.service';
import { ASSET_TAG } from '../shared/constants/app.constant';
import {
  AssetDocumentsResponse,
  AssetIssuesResponse,
  AssetListResponse,
  AssetUpdatesResponse,
  AuditLogsResponse,
  SiteAuditLogsResponse,
  SiteUpdatesResponse,
} from './types/asset-response.types';
import { InsightService } from '../insight/insight.service';
import { PermissionService } from '../shared/services/permission.service';

const ASSET_CACHE_KEYS = {
  ASSET: (assetId: number) => `asset:${assetId}`,
  ASSET_LIST: (
    siteId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `asset:list:${siteId}:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  SITE_ASSETS: (siteId: number) => `site:${siteId}:assets`,
  USER_SITE_ROLE: (userId: number, siteId: number) =>
    `user:${userId}:site:${siteId}:role`,
  ASSET_DETAILS: (assetId: number, siteId: number) =>
    `asset:${assetId}:site:${siteId}:details`,
  SITE: (siteId: number) => `site:${siteId}`,
  ASSET_ISSUES: (
    assetId: number,
    page?: number | string,
    limit?: number | string,
  ) => `asset:${assetId}:issues:${page || '*'}:${limit || '*'}`,
  SITE_ISSUES: (
    siteId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `site:${siteId}:issues:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  ASSET_DOCUMENTS: (
    assetId: number,
    page?: number | string,
    limit?: number | string,
    search?: string,
  ) =>
    `asset:${assetId}:documents:${page || '*'}:${limit || '*'}:${search || '*'}`,
  ASSET_UPDATES: (
    assetId: number,
    page?: number | string,
    limit?: number | string,
  ) => `asset:${assetId}:updates:${page || '*'}:${limit || '*'}`,
  SITE_UPDATES: (
    siteId: number,
    page?: number | string,
    limit?: number | string,
    search?: string,
  ) => `site:${siteId}:updates:${page || '*'}:${limit || '*'}:${search || '*'}`,
  ASSET_AUDIT: (
    assetId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `asset:${assetId}:audit:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  SITE_AUDIT: (
    siteId: number,
    page?: number | string,
    limit?: number | string,
    filterHash?: string,
  ) =>
    `site:${siteId}:audit:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
};

@Injectable()
export class AssetService {
  private readonly logger = new Logger(AssetService.name);

  constructor(
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(AssetUpdate)
    private assetUpdateRepository: Repository<AssetUpdate>,
    @InjectRepository(AssetAuditLog)
    private auditLogRepository: Repository<AssetAuditLog>,
    @InjectRepository(AssetDocument)
    private assetDocumentRepository: Repository<AssetDocument>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(AssetIssue)
    private assetIssueRepository: Repository<AssetIssue>,
    private cacheService: CacheService,
    private insightService: InsightService,
    private permissionService: PermissionService,
  ) {}

  private async invalidateChatResponseCache(
    assetTagId: string | null | undefined,
  ): Promise<void> {
    if (!assetTagId) return;

    try {
      await this.cacheService.delPattern(`chat:asset:response:${assetTagId}:*`);
      this.logger.debug(
        `[CHAT CACHE] Invalidated chat responses for asset tag "${assetTagId}"`,
      );
    } catch (err) {
      this.logger.error(
        `[CHAT CACHE] Failed to invalidate for tag "${assetTagId}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }

  private async invalidateAssetCaches(
    assetId: number,
    siteId: number,
  ): Promise<void> {
    const site = await this.permissionService.getSiteWithOrg(siteId);

    const promises = [
      this.cacheService.del(ASSET_CACHE_KEYS.ASSET(assetId)),
      this.cacheService.del(ASSET_CACHE_KEYS.ASSET_DETAILS(assetId, siteId)),
      this.cacheService.delPattern(`asset:list:${siteId}:*`),
      this.cacheService.delPattern(`site:${siteId}:assets`),
      this.cacheService.delPattern(`asset:${assetId}:issues:*`),
      this.cacheService.delPattern(`asset:${assetId}:documents:*`),
      this.cacheService.delPattern(`asset:${assetId}:updates:*`),
      this.cacheService.delPattern(`asset:${assetId}:audit:*`),
      this.insightService.invalidateSiteInsightCaches(siteId),
    ];

    if (site) {
      promises.push(
        this.insightService.invalidateGlobalInsightCaches(site.organizationId),
      );
    }

    const results = await Promise.allSettled(promises);
    const failures = results
      .map((r, idx) =>
        r.status === 'rejected' ? { idx, reason: r.reason as unknown } : null,
      )
      .filter((f): f is { idx: number; reason: unknown } => f !== null);

    if (failures.length > 0) {
      const failureMsg = failures
        .map(
          (f) =>
            `Cache[${f.idx}]: ${f.reason instanceof Error ? f.reason.message : String(f.reason)}`,
        )
        .join(', ');
      this.logger.warn(
        `⚠️ ${failures.length}/${promises.length} asset cache invalidations failed for asset ${assetId}: ${failureMsg}`,
      );
    }
  }

  private async getSiteWithOrg(siteId: number): Promise<Site | null> {
    const cacheKey = `site:${siteId}:with-org`;
    const cached = await this.cacheService.get<Site>(cacheKey);
    if (cached) return cached;

    const site = await this.permissionService.getSiteWithOrg(siteId);

    if (site) {
      await this.cacheService.set(cacheKey, site, 3600);
    }

    return site;
  }

  private async invalidateSiteCaches(siteId: number): Promise<void> {
    const promises = [
      this.cacheService.delPattern(`asset:list:${siteId}:*`),
      this.cacheService.delPattern(`site:${siteId}:assets`),
      this.cacheService.delPattern(`site:${siteId}:issues:*`),
      this.cacheService.delPattern(`site:${siteId}:updates:*`),
      this.cacheService.delPattern(`site:${siteId}:audit:*`),
      this.insightService.invalidateSiteInsightCaches(siteId),
    ];

    const site = await this.permissionService.getSiteWithOrg(siteId);

    if (site) {
      promises.push(
        this.insightService.invalidateGlobalInsightCaches(site.organizationId),
      );
    }

    await Promise.all(promises);
  }

  private async invalidateDepartmentIssueCaches(
    assetId: number,
    siteId: number,
  ): Promise<void> {
    const asset = await this.assetRepository.findOne({
      where: { id: assetId },
      select: ['departmentId'],
    });

    const promises: Promise<any>[] = [
      this.cacheService.delPattern(`dept:*:issues:*`),
      this.cacheService.delPattern(`dept:*:asset:${assetId}:issues:*`),
      this.cacheService.delPattern(`dept:summary:${siteId}:*`),
    ];

    if (asset?.departmentId) {
      promises.push(
        this.cacheService.delPattern(`dept:${asset.departmentId}:issues:*`),
        this.cacheService.del(
          `dept:${asset.departmentId}:site:${siteId}:details`,
        ),
        this.cacheService.delPattern(
          `dept:${asset.departmentId}:asset:${assetId}:issues:*`,
        ),
      );
    }

    await Promise.all(promises);
  }

  private async canCreate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.permissionService.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  private async canUpdate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.permissionService.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  private async canDelete(userId: number, siteId: number): Promise<boolean> {
    const role = await this.permissionService.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  private async canRead(userId: number, siteId: number): Promise<boolean> {
    await this.permissionService.checkUserRole(userId, siteId);
    return true;
  }

  private getUTCDate(date: Date): Date {
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
  }

  private addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }

  private addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    result.setMonth(result.getMonth() + months);
    return result;
  }

  private addYears(date: Date, years: number): Date {
    const result = new Date(date);
    result.setFullYear(result.getFullYear() + years);
    return result;
  }

  private getNextCustomDate(
    startDate: Date,
    customDays: number[],
  ): Date | null {
    if (!customDays || customDays.length === 0) return null;

    const today = this.getUTCDate(new Date());
    const currentDate = new Date(startDate);

    for (let i = 0; i < 365; i++) {
      const utcDate = this.getUTCDate(currentDate);

      if (customDays.includes(utcDate.getDay())) {
        if (utcDate >= today) {
          return utcDate;
        }
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    return null;
  }

  private calculateNextMaintenanceDate(asset: Asset): Date | null {
    if (
      !asset.maintenanceScheduleConfig ||
      !asset.maintenanceScheduleConfig.startDate
    ) {
      return null;
    }

    const config = asset.maintenanceScheduleConfig;
    const startDate = this.getUTCDate(new Date(config.startDate));
    const today = this.getUTCDate(new Date());

    if (startDate > today) {
      return startDate;
    }

    let nextDate = new Date(startDate);

    switch (config.frequency) {
      case MaintenanceScheduleFrequency.DAILY:
        while (nextDate <= today) {
          nextDate = this.addDays(nextDate, 1);
        }
        return nextDate;

      case MaintenanceScheduleFrequency.WEEKLY:
        while (nextDate <= today) {
          nextDate = this.addDays(nextDate, 7);
        }
        return nextDate;

      case MaintenanceScheduleFrequency.MONTHLY:
        while (nextDate <= today) {
          nextDate = this.addMonths(nextDate, 1);
        }
        return nextDate;

      case MaintenanceScheduleFrequency.QUARTERLY:
        while (nextDate <= today) {
          nextDate = this.addMonths(nextDate, 3);
        }
        return nextDate;

      case MaintenanceScheduleFrequency.YEARLY:
        while (nextDate <= today) {
          nextDate = this.addYears(nextDate, 1);
        }
        return nextDate;

      case MaintenanceScheduleFrequency.CUSTOM:
        if (!config.customDays || config.customDays.length === 0) {
          throw new BadRequestException(
            'Custom maintenance schedule requires customDays',
          );
        }
        return this.getNextCustomDate(startDate, config.customDays);

      default: {
        const frequency = config.frequency as string;
        throw new Error(`Unhandled frequency: ${frequency}`);
      }
    }
  }

  private calculateLastMaintenanceDate(asset: Asset): Date | null {
    if (
      !asset.maintenanceScheduleConfig ||
      !asset.maintenanceScheduleConfig.startDate
    ) {
      return null;
    }

    const config = asset.maintenanceScheduleConfig;
    const startDate = this.getUTCDate(new Date(config.startDate));
    const today = this.getUTCDate(new Date());

    if (startDate > today) {
      return null;
    }

    let lastDate = new Date(startDate);

    switch (config.frequency) {
      case MaintenanceScheduleFrequency.DAILY:
        while (this.addDays(lastDate, 1) <= today) {
          lastDate = this.addDays(lastDate, 1);
        }
        return lastDate;

      case MaintenanceScheduleFrequency.WEEKLY:
        while (this.addDays(lastDate, 7) <= today) {
          lastDate = this.addDays(lastDate, 7);
        }
        return lastDate;

      case MaintenanceScheduleFrequency.MONTHLY:
        while (this.addMonths(lastDate, 1) <= today) {
          lastDate = this.addMonths(lastDate, 1);
        }
        return lastDate;

      case MaintenanceScheduleFrequency.QUARTERLY:
        while (this.addMonths(lastDate, 3) <= today) {
          lastDate = this.addMonths(lastDate, 3);
        }
        return lastDate;

      case MaintenanceScheduleFrequency.YEARLY:
        while (this.addYears(lastDate, 1) <= today) {
          lastDate = this.addYears(lastDate, 1);
        }
        return lastDate;

      case MaintenanceScheduleFrequency.CUSTOM:
        if (!config.customDays || config.customDays.length === 0) {
          throw new BadRequestException(
            'Custom maintenance schedule requires customDays',
          );
        }
        return this.getLastCustomDate(startDate, config.customDays);

      default: {
        const frequency = config.frequency as string;
        throw new Error(`Unhandled frequency: ${frequency}`);
      }
    }
  }

  private getLastCustomDate(
    startDate: Date,
    customDays: number[],
  ): Date | null {
    if (!customDays || customDays.length === 0) return null;

    const today = this.getUTCDate(new Date());
    const currentDate = new Date(today);

    for (let i = 0; i <= 365; i++) {
      const utcDate = this.getUTCDate(currentDate);

      if (utcDate < startDate) {
        break;
      }

      if (customDays.includes(utcDate.getDay())) {
        return utcDate;
      }
      currentDate.setDate(currentDate.getDate() - 1);
    }

    return null;
  }

  private calculateMaintenanceUpToDate(asset: Asset): boolean {
    if (!asset.nextMaintenanceDate) {
      return true;
    }

    const nextMaintenanceDate = this.getUTCDate(
      new Date(asset.nextMaintenanceDate),
    );
    const today = this.getUTCDate(new Date());

    return nextMaintenanceDate >= today;
  }

  async checkTagExists(assetTagId: string): Promise<boolean> {
    const asset = await this.assetRepository.findOne({
      where: { assetTagId },
      select: ['id'],
    });
    return !!asset;
  }

  async generateAssetTagId(siteId: number): Promise<string> {
    const site = await this.permissionService.getSiteWithOrg(siteId);

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const orgInitials = site.organization.name
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, ASSET_TAG.PREFIX_LENGTH)
      .toUpperCase();

    const lastAsset = await this.assetRepository
      .createQueryBuilder('asset')
      .where('asset.assetTagId LIKE :prefix', {
        prefix: `${orgInitials}-%`,
      })
      .orderBy(
        `CAST(SUBSTRING(asset.assetTagId, ${orgInitials.length + 2}) AS UNSIGNED)`,
        'DESC',
      )
      .getOne();

    let startCounter = 1;
    if (lastAsset?.assetTagId) {
      const match = lastAsset.assetTagId.match(/-(\d+)$/);
      if (match) {
        startCounter = parseInt(match[1], 10) + 1;
      }
    }

    for (
      let counter = startCounter;
      counter <= startCounter + ASSET_TAG.MAX_RETRIES;
      counter++
    ) {
      const assetTagId = `${orgInitials}-${String(counter).padStart(4, '0')}`;

      const exists = await this.assetRepository.findOne({
        where: { assetTagId },
      });

      if (!exists) {
        return assetTagId;
      }
    }

    throw new ConflictException(
      `Unable to generate unique asset tag ID for organization ${site.organization.name} after ${ASSET_TAG.MAX_RETRIES} attempts. Consider archiving old assets.`,
    );
  }

  private async createAuditLog(
    assetId: number,
    actionType: AuditActionType,
    userId: number,
    description: string,
    oldValue?: string,
    newValue?: string,
  ) {
    const auditLog = this.auditLogRepository.create({
      assetId,
      actionType,
      performedBy: userId,
      description,
      oldValue: oldValue || null,
      newValue: newValue || null,
    });

    await this.auditLogRepository.save(auditLog);
  }

  private formatAssetResponse(
    asset: Asset & { maintenanceUpToDate?: boolean },
  ): Partial<Asset> & { maintenanceUpToDate?: boolean } {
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

    if (formatted.creator !== null && formatted.creator !== undefined) {
      delete formatted.createdBy;
    } else {
      delete formatted.creator;
    }

    if (formatted.updater !== null && formatted.updater !== undefined) {
      delete formatted.updatedBy;
    } else {
      delete formatted.updater;
    }

    delete formatted.siteId;
    delete formatted.organizationId;

    return formatted as Partial<Asset> & { maintenanceUpToDate?: boolean };
  }

  async createAsset(
    userId: number,
    siteId: number,
    createAssetDto: CreateAssetDto,
  ) {
    await this.permissionService.canCreate(userId, siteId);

    const site = await this.permissionService.getSiteWithOrg(siteId);

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    if (createAssetDto.assetTagId) {
      const existing = await this.assetRepository.findOne({
        where: { assetTagId: createAssetDto.assetTagId },
      });
      if (existing) {
        throw new ConflictException(
          `Asset tag "${createAssetDto.assetTagId}" already exists`,
        );
      }
    }

    if (
      (createAssetDto.maintenanceScheduleConfig
        ?.frequency as MaintenanceScheduleFrequency) ===
      MaintenanceScheduleFrequency.CUSTOM
    ) {
      if (
        !createAssetDto.maintenanceScheduleConfig?.customDays ||
        createAssetDto.maintenanceScheduleConfig.customDays.length === 0
      ) {
        throw new BadRequestException(
          'Custom maintenance schedule requires customDays',
        );
      }
    }

    const assetTagId = createAssetDto.assetTagId
      ? createAssetDto.assetTagId
      : await this.generateAssetTagId(siteId);

    const toNumber = (value: any): number | null => {
      if (value === null || value === undefined) return null;
      const num = Number(value);
      return isNaN(num) ? null : num;
    };

    const assetData: Partial<Asset> = {
      name: createAssetDto.name,
      assetTagId,
      assetImage: createAssetDto.assetImage || null,
      description: createAssetDto.description || null,
      purchaseDate: createAssetDto.purchaseDate || null,
      purchaseCost: toNumber(createAssetDto.purchaseCost),
      currentValue: toNumber(createAssetDto.currentValue),
      purchasedFrom: createAssetDto.purchasedFrom || null,
      brand: createAssetDto.brand || null,
      model: createAssetDto.model || null,
      serialNumber: createAssetDto.serialNumber || null,
      warrantyExpiry: createAssetDto.warrantyExpiry || null,
      locationId: createAssetDto.locationId || null,
      complianceStatusId: createAssetDto.complianceStatusId || null,
      healthStatusId: createAssetDto.healthStatusId || null,
      assetStateId: createAssetDto.assetStateId || null,
      criticalityId: createAssetDto.criticalityId || null,
      categoryId: createAssetDto.categoryId || null,
      departmentId: createAssetDto.departmentId || null,
      assignedToId: createAssetDto.assignedToId || null,
      lastMaintenanceDate: createAssetDto.lastMaintenanceDate || null,
      nextMaintenanceDate: createAssetDto.nextMaintenanceDate || null,
      maintenanceScheduleFrequency:
        createAssetDto.maintenanceScheduleConfig?.frequency ||
        (createAssetDto.maintenanceScheduleFrequency as MaintenanceScheduleFrequency) ||
        null,
      maintenanceScheduleConfig:
        createAssetDto.maintenanceScheduleConfig || null,
      failureProbability: createAssetDto.failureProbability || null,
      maintainedById: createAssetDto.maintainedById || null,
      siteId,
      organizationId: site.organizationId,
      createdBy: userId,
    };

    const asset = this.assetRepository.create(assetData);
    await this.assetRepository.save(asset);

    if (asset.maintenanceScheduleConfig) {
      asset.lastMaintenanceDate = this.calculateLastMaintenanceDate(asset);
      asset.nextMaintenanceDate = this.calculateNextMaintenanceDate(asset);
      asset.maintenanceUpToDate = this.calculateMaintenanceUpToDate(asset);
      await this.assetRepository.save(asset);
    }

    await this.createAuditLog(
      asset.id,
      AuditActionType.ASSET_CREATED,
      userId,
      `Asset "${asset.name}" created`,
    );

    await this.invalidateSiteCaches(siteId);

    const fullAsset = await this.getAssetDetails(userId, siteId, asset.id);

    return {
      message: 'Asset created successfully',
      asset: fullAsset,
    };
  }

  async getAssets(userId: number, siteId: number, filterDto: AssetFilterDto) {
    const role = await this.permissionService.checkUserRole(userId, siteId);

    const page = filterDto.page || 1;
    const limit = Math.min(filterDto.limit || 10, 100);

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    // General users can only see assets assigned to them
    const effectiveFilterDto = { ...filterDto };
    if (role === SiteMemberRole.GENERAL_USER) {
      effectiveFilterDto.assignedToId = userId;
    }

    const filterHash = this.generateFilterHash(effectiveFilterDto);
    const cacheKey = ASSET_CACHE_KEYS.ASSET_LIST(
      siteId,
      page,
      limit,
      filterHash,
    );

    const cached = await this.cacheService.get<AssetListResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * limit;

    let query = this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .leftJoinAndSelect('asset.assetState', 'assetState')
      .leftJoinAndSelect('asset.department', 'department')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.assignedTo', 'assignedTo')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .where('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true });

    if (effectiveFilterDto.search) {
      query = query.andWhere(
        '(LOWER(asset.name) LIKE LOWER(:search) OR ' +
          'LOWER(asset.assetTagId) LIKE LOWER(:search) OR ' +
          'LOWER(asset.brand) LIKE LOWER(:search) OR ' +
          'LOWER(asset.model) LIKE LOWER(:search))',
        { search: `%${effectiveFilterDto.search}%` },
      );
    }

    if (effectiveFilterDto.categoryId) {
      query = query.andWhere('asset.categoryId = :categoryId', {
        categoryId: effectiveFilterDto.categoryId,
      });
    }

    if (effectiveFilterDto.healthStatusId) {
      query = query.andWhere('asset.healthStatusId = :healthStatusId', {
        healthStatusId: effectiveFilterDto.healthStatusId,
      });
    }

    if (effectiveFilterDto.complianceStatusId) {
      query = query.andWhere('asset.complianceStatusId = :complianceStatusId', {
        complianceStatusId: effectiveFilterDto.complianceStatusId,
      });
    }

    if (effectiveFilterDto.assetStateId) {
      query = query.andWhere('asset.assetStateId = :assetStateId', {
        assetStateId: effectiveFilterDto.assetStateId,
      });
    }

    if (effectiveFilterDto.criticalityId) {
      query = query.andWhere('asset.criticalityId = :criticalityId', {
        criticalityId: effectiveFilterDto.criticalityId,
      });
    }

    if (effectiveFilterDto.departmentId) {
      query = query.andWhere('asset.departmentId = :departmentId', {
        departmentId: effectiveFilterDto.departmentId,
      });
    }

    if (effectiveFilterDto.locationId) {
      query = query.andWhere('asset.locationId = :locationId', {
        locationId: effectiveFilterDto.locationId,
      });
    }

    if (effectiveFilterDto.assignedToId) {
      query = query.andWhere('asset.assignedToId = :assignedToId', {
        assignedToId: effectiveFilterDto.assignedToId,
      });
    }

    if (effectiveFilterDto.maintainedById) {
      query = query.andWhere('asset.maintainedById = :maintainedById', {
        maintainedById: effectiveFilterDto.maintainedById,
      });
    }

    query = query.orderBy('asset.createdAt', 'DESC');

    const [assets, total] = await query
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const assetsWithMaintenance = assets.map((asset) => ({
      ...asset,
      maintenanceUpToDate: this.calculateMaintenanceUpToDate(asset),
    }));

    let filteredAssets = assetsWithMaintenance;
    let filteredTotal = total;

    if (effectiveFilterDto.maintenanceUpToDate !== undefined) {
      filteredAssets = assetsWithMaintenance.filter(
        (asset) =>
          asset.maintenanceUpToDate === effectiveFilterDto.maintenanceUpToDate,
      );
      filteredTotal = filteredAssets.length;
    }

    const formattedAssets = filteredAssets.map((asset) =>
      this.formatAssetResponse(asset),
    );

    const totalPages = Math.ceil(filteredTotal / limit);

    const response = {
      message: `Found ${total} asset(s)`,
      assets: formattedAssets,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getAssetDetails(
    userId: number,
    siteId: number,
    assetId: number,
  ): Promise<Partial<Asset> & { maintenanceUpToDate?: boolean }> {
    const role = await this.permissionService.checkUserRole(userId, siteId);

    const cacheKey = ASSET_CACHE_KEYS.ASSET_DETAILS(assetId, siteId);
    const cached = await this.cacheService.get<
      Partial<Asset> & { maintenanceUpToDate?: boolean }
    >(cacheKey);

    let assetDetails: Partial<Asset> & { maintenanceUpToDate?: boolean };

    if (cached) {
      assetDetails = cached;
    } else {
      const asset = await this.assetRepository.findOne({
        where: { id: assetId, siteId, isActive: true },
        relations: [
          'category',
          'healthStatus',
          'complianceStatus',
          'assetState',
          'department',
          'location',
          'criticality',
          'assignedTo',
          'maintainedBy',
          'creator',
          'updater',
        ],
      });

      if (!asset) {
        throw new NotFoundException('Asset not found');
      }

      const assetWithMaintenance: Asset & { maintenanceUpToDate: boolean } = {
        ...asset,
        maintenanceUpToDate: this.calculateMaintenanceUpToDate(asset),
      };

      assetDetails = this.formatAssetResponse(assetWithMaintenance);
      await this.cacheService.set(cacheKey, assetDetails, 600);
    }

    // General users can only view assets assigned to them
    if (
      role === SiteMemberRole.GENERAL_USER &&
      assetDetails.assignedTo?.id !== userId
    ) {
      throw new ForbiddenException(
        'General users can only view assets assigned to them',
      );
    }

    return assetDetails;
  }

  async updateAsset(
    userId: number,
    siteId: number,
    assetId: number,
    updateAssetDto: UpdateAssetDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;

    const toNumber = (value: any): number | null => {
      if (value === null || value === undefined) return null;
      const num = Number(value);
      return isNaN(num) ? null : num;
    };

    const oldValues: string[] = [];
    const newValues: string[] = [];

    Object.keys(updateAssetDto).forEach((key) => {
      const value = updateAssetDto[key as keyof UpdateAssetDto];

      if (
        value === undefined ||
        value === null ||
        key === 'maintenanceScheduleConfig'
      ) {
        return;
      }

      const assetKey = this.mapDtoKeyToAssetKey(key);
      let oldValue: string | number | null = asset[assetKey as keyof Asset] as
        | string
        | number
        | null;
      let newValue: string | number | null = value as string | number | null;

      if (
        ['purchaseCost', 'currentValue', 'failureProbability'].includes(
          assetKey,
        )
      ) {
        oldValue = toNumber(oldValue);
        newValue = toNumber(newValue);
      }

      if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
        const oldValueStr =
          oldValue !== null && oldValue !== undefined
            ? typeof oldValue === 'object'
              ? JSON.stringify(oldValue)
              : String(oldValue)
            : 'null';
        const newValueStr =
          typeof newValue === 'object'
            ? JSON.stringify(newValue)
            : String(newValue);

        oldValues.push(`${key}: ${oldValueStr}`);
        newValues.push(`${key}: ${newValueStr}`);

        if (assetKey in asset) {
          (asset[assetKey as keyof Asset] as unknown) = newValue;
        }
      }
    });

    if (updateAssetDto.maintenanceScheduleConfig !== undefined) {
      if (updateAssetDto.maintenanceScheduleConfig === null) {
        const oldSchedule = asset.maintenanceScheduleConfig;
        asset.maintenanceScheduleConfig = null;
        asset.maintenanceScheduleFrequency = null;
        asset.lastMaintenanceDate = null;
        asset.nextMaintenanceDate = null;
        asset.maintenanceUpToDate = true;

        oldValues.push(
          `maintenanceScheduleConfig: ${
            oldSchedule ? JSON.stringify(oldSchedule) : 'null'
          }`,
        );
        newValues.push('maintenanceScheduleConfig: null');
      } else {
        if (
          (updateAssetDto.maintenanceScheduleConfig
            .frequency as MaintenanceScheduleFrequency) ===
          MaintenanceScheduleFrequency.CUSTOM
        ) {
          if (
            !updateAssetDto.maintenanceScheduleConfig.customDays ||
            updateAssetDto.maintenanceScheduleConfig.customDays.length === 0
          ) {
            throw new BadRequestException(
              'Custom maintenance schedule requires customDays',
            );
          }
        }
        const oldSchedule = asset.maintenanceScheduleConfig;
        const newSchedule = {
          frequency: updateAssetDto.maintenanceScheduleConfig.frequency,
          customDays: updateAssetDto.maintenanceScheduleConfig.customDays || [],
          startDate: updateAssetDto.maintenanceScheduleConfig.startDate,
          endDate: updateAssetDto.maintenanceScheduleConfig.endDate || null,
          neverEnding: updateAssetDto.maintenanceScheduleConfig.neverEnding,
          excludeWeekends:
            updateAssetDto.maintenanceScheduleConfig.excludeWeekends || false,
        };

        if (JSON.stringify(oldSchedule) !== JSON.stringify(newSchedule)) {
          asset.maintenanceScheduleConfig = newSchedule;
          asset.maintenanceScheduleFrequency =
            updateAssetDto.maintenanceScheduleConfig.frequency;

          asset.lastMaintenanceDate = this.calculateLastMaintenanceDate(asset);
          asset.nextMaintenanceDate = this.calculateNextMaintenanceDate(asset);
          asset.maintenanceUpToDate = this.calculateMaintenanceUpToDate(asset);

          oldValues.push(
            `maintenanceScheduleConfig: ${
              oldSchedule ? JSON.stringify(oldSchedule) : 'null'
            }`,
          );
          newValues.push(
            `maintenanceScheduleConfig: ${JSON.stringify(newSchedule)}`,
          );
        }
      }
    }

    asset.updatedBy = userId;
    await this.assetRepository.save(asset);

    if (oldValues.length > 0) {
      await this.createAuditLog(
        assetId,
        AuditActionType.ASSET_UPDATED,
        userId,
        'Asset information updated',
        oldValues.join(', '),
        newValues.join(', '),
      );
    }

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Asset updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  private mapDtoKeyToAssetKey(dtoKey: string): string {
    const mapping: { [key: string]: string } = {
      assetImage: 'assetImage',
      imagePath: 'assetImage',
      purchaseCost: 'purchaseCost',
      purchasePrice: 'purchaseCost',
      currentValue: 'currentValue',
      serialNo: 'serialNumber',
      serialNumber: 'serialNumber',
      warrantyExpiry: 'warrantyExpiry',
      warrantyExpiryDate: 'warrantyExpiry',
      maintenanceUpToDate: 'maintenanceUpToDate',
      lastMaintenanceDate: 'lastMaintenanceDate',
      nextMaintenanceDate: 'nextMaintenanceDate',
      maintenanceScheduleFrequency: 'maintenanceScheduleFrequency',
      maintenanceScheduleConfig: 'maintenanceScheduleConfig',
      failureProbability: 'failureProbability',
    };

    return mapping[dtoKey] || dtoKey;
  }

  async deleteAsset(userId: number, siteId: number, assetId: number) {
    await this.canDelete(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;

    asset.isActive = false;
    asset.updatedBy = userId;
    await this.assetRepository.save(asset);

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return { message: 'Asset deleted successfully' };
  }

  async updateMaintenance(
    userId: number,
    siteId: number,
    assetId: number,
    updateMaintenanceDto: UpdateMaintenanceDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldStatus = asset.maintenanceUpToDate;
    const oldLastDate = asset.lastMaintenanceDate;
    const oldNextDate = asset.nextMaintenanceDate;
    const oldMaintainedBy = asset.maintainedById;

    if (updateMaintenanceDto.lastMaintenanceDate !== undefined) {
      asset.lastMaintenanceDate = updateMaintenanceDto.lastMaintenanceDate;
    }

    if (updateMaintenanceDto.nextMaintenanceDate !== undefined) {
      asset.nextMaintenanceDate = updateMaintenanceDto.nextMaintenanceDate;
    }

    if (updateMaintenanceDto.maintainedById !== undefined) {
      asset.maintainedById = updateMaintenanceDto.maintainedById;
    }

    if (asset.nextMaintenanceDate) {
      asset.maintenanceUpToDate = this.calculateMaintenanceUpToDate(asset);
    }

    asset.updatedBy = userId;
    await this.assetRepository.save(asset);

    await this.createAuditLog(
      assetId,
      AuditActionType.MAINTENANCE_COMPLETED,
      userId,
      'Maintenance information updated',
      JSON.stringify({
        upToDate: oldStatus,
        lastDate: oldLastDate,
        nextDate: oldNextDate,
        maintainedBy: oldMaintainedBy,
      }),
      JSON.stringify({
        upToDate: asset.maintenanceUpToDate,
        lastDate: asset.lastMaintenanceDate,
        nextDate: asset.nextMaintenanceDate,
        maintainedBy: asset.maintainedById,
      }),
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Maintenance information updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateMaintenanceSchedule(
    userId: number,
    siteId: number,
    assetId: number,
    scheduleDto: MaintenanceScheduleDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldSchedule = asset.maintenanceScheduleConfig;

    if (
      (scheduleDto.frequency as MaintenanceScheduleFrequency) ===
      MaintenanceScheduleFrequency.CUSTOM
    ) {
      if (!scheduleDto.customDays || scheduleDto.customDays.length === 0) {
        throw new BadRequestException(
          'Custom maintenance schedule requires customDays',
        );
      }
    }

    asset.maintenanceScheduleFrequency = scheduleDto.frequency;
    asset.maintenanceScheduleConfig = {
      frequency: scheduleDto.frequency,
      customDays: scheduleDto.customDays || [],
      startDate: scheduleDto.startDate,
      endDate: scheduleDto.endDate,
      neverEnding: scheduleDto.neverEnding,
      excludeWeekends: scheduleDto.excludeWeekends || false,
    };

    asset.lastMaintenanceDate = this.calculateLastMaintenanceDate(asset);
    asset.nextMaintenanceDate = this.calculateNextMaintenanceDate(asset);
    asset.maintenanceUpToDate = this.calculateMaintenanceUpToDate(asset);

    asset.updatedBy = userId;
    await this.assetRepository.save(asset);

    await this.createAuditLog(
      assetId,
      AuditActionType.MAINTENANCE_SCHEDULE_UPDATED,
      userId,
      'Maintenance schedule updated',
      JSON.stringify(oldSchedule),
      JSON.stringify(asset.maintenanceScheduleConfig),
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Maintenance schedule updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateFailureProbability(
    userId: number,
    siteId: number,
    assetId: number,
    failureDto: UpdateFailureProbabilityDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.failureProbability;
    asset.failureProbability = failureDto.failureProbability;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    await this.createAuditLog(
      assetId,
      AuditActionType.FAILURE_PROBABILITY_UPDATED,
      userId,
      'Failure probability updated',
      oldValue?.toString() || 'null',
      asset.failureProbability.toString(),
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Failure probability updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateHealthStatus(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateHealthStatusDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['healthStatus'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.healthStatus?.name || 'null';
    asset.healthStatusId = dto.healthStatusId;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['healthStatus'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.HEALTH_UPDATED,
      userId,
      'Health status updated',
      oldValue,
      updatedAsset.healthStatus?.name || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Health status updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateComplianceStatus(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateComplianceStatusDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['complianceStatus'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.complianceStatus?.name || 'null';
    asset.complianceStatusId = dto.complianceStatusId;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['complianceStatus'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.COMPLIANCE_UPDATED,
      userId,
      'Compliance status updated',
      oldValue,
      updatedAsset.complianceStatus?.name || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Compliance status updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateCriticality(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateCriticalityDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['criticality'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.criticality?.name || 'null';
    asset.criticalityId = dto.criticalityId;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['criticality'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.CRITICALITY_UPDATED,
      userId,
      'Criticality updated',
      oldValue,
      updatedAsset.criticality?.name || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Criticality updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateAssetState(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateAssetStateDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['assetState'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.assetState?.name || 'null';
    asset.assetStateId = dto.assetStateId;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['assetState'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.STATE_UPDATED,
      userId,
      'Asset state updated',
      oldValue,
      updatedAsset.assetState?.name || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Asset state updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateAssignedTo(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateAssignedToDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['assignedTo'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.assignedTo?.email || 'null';
    asset.assignedToId = dto.assignedToId;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['assignedTo'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.ASSIGNED_TO_UPDATED,
      userId,
      'Assigned to updated',
      oldValue,
      updatedAsset.assignedTo?.email || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Assigned to updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async updateMaintainedBy(
    userId: number,
    siteId: number,
    assetId: number,
    dto: UpdateMaintainedByDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
      relations: ['maintainedBy'],
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assetTagId = asset.assetTagId;
    const oldValue = asset.maintainedBy?.email || 'null';
    asset.maintainedById = dto.maintainedById;
    asset.updatedBy = userId;

    await this.assetRepository.save(asset);

    const updatedAsset = await this.assetRepository.findOne({
      where: { id: assetId },
      relations: ['maintainedBy'],
    });

    if (!updatedAsset) {
      throw new NotFoundException('Asset not found after update');
    }

    await this.createAuditLog(
      assetId,
      AuditActionType.MAINTAINED_BY_UPDATED,
      userId,
      'Maintained by updated',
      oldValue,
      updatedAsset.maintainedBy?.email || 'null',
    );

    await Promise.all([
      this.invalidateAssetCaches(assetId, siteId),
      this.invalidateChatResponseCache(assetTagId),
    ]);

    return {
      message: 'Maintained by updated successfully',
      asset: await this.getAssetDetails(userId, siteId, assetId),
    };
  }

  async createAssetUpdate(
    userId: number,
    siteId: number,
    assetId: number,
    createUpdateDto: CreateAssetUpdateDto,
  ) {
    await this.canRead(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const update = this.assetUpdateRepository.create({
      assetId,
      content: createUpdateDto.content,
      createdBy: userId,
    });

    await this.assetUpdateRepository.save(update);

    await this.cacheService.delPattern(`site:${siteId}:updates:*`);
    await this.cacheService.delPattern(`asset:${assetId}:updates:*`);

    return {
      message: 'Asset update created successfully',
      update: await this.assetUpdateRepository.findOne({
        where: { id: update.id },
        relations: ['creator'],
      }),
    };
  }

  async getAssetUpdates(
    userId: number,
    siteId: number,
    assetId: number,
    page: number = 1,
    limit: number = 10,
  ) {
    await this.canRead(userId, siteId);

    const cacheKey = ASSET_CACHE_KEYS.ASSET_UPDATES(assetId, page, limit);
    const cached = await this.cacheService.get<AssetUpdatesResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    const [updates, total] = await this.assetUpdateRepository.findAndCount({
      where: { assetId },
      relations: ['creator'],
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} update(s)`,
      updates,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async deleteAssetUpdate(
    userId: number,
    siteId: number,
    assetId: number,
    updateId: number,
  ) {
    await this.canRead(userId, siteId);

    const update = await this.assetUpdateRepository.findOne({
      where: { id: updateId, assetId },
    });

    if (!update) {
      throw new NotFoundException('Update not found');
    }

    const role = await this.permissionService.checkUserRole(userId, siteId);
    if (
      update.createdBy !== userId &&
      ![SiteMemberRole.SUPERADMIN, SiteMemberRole.SITE_ADMIN].includes(role)
    ) {
      throw new ForbiddenException('Cannot delete this update');
    }

    await this.assetUpdateRepository.remove(update);

    await this.cacheService.delPattern(`site:${siteId}:updates:*`);
    await this.cacheService.delPattern(`asset:${assetId}:updates:*`);

    return { message: 'Update deleted successfully' };
  }

  async createAssetDocument(
    userId: number,
    siteId: number,
    assetId: number,
    createDocumentDto: CreateAssetDocumentDto,
  ) {
    await this.canUpdate(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const document = this.assetDocumentRepository.create({
      ...createDocumentDto,
      assetId,
      uploadedBy: userId,
    });

    await this.assetDocumentRepository.save(document);

    await this.createAuditLog(
      assetId,
      AuditActionType.DOCUMENT_ADDED,
      userId,
      `Document "${document.name}" added`,
    );

    await this.cacheService.delPattern(`asset:${assetId}:documents:*`);

    return {
      message: 'Document added successfully',
      document: await this.assetDocumentRepository.findOne({
        where: { id: document.id },
        relations: ['uploader'],
      }),
    };
  }

  async getAssetDocuments(
    userId: number,
    siteId: number,
    assetId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
  ) {
    await this.canRead(userId, siteId);

    const cacheKey = ASSET_CACHE_KEYS.ASSET_DOCUMENTS(
      assetId,
      page,
      limit,
      search,
    );
    const cached =
      await this.cacheService.get<AssetDocumentsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    let query = this.assetDocumentRepository
      .createQueryBuilder('document')
      .leftJoinAndSelect('document.uploader', 'uploader')
      .where('document.assetId = :assetId', { assetId });

    if (search) {
      query = query.andWhere(
        '(LOWER(document.name) LIKE LOWER(:search) OR ' +
          'LOWER(document.url) LIKE LOWER(:search) OR ' +
          'LOWER(uploader.name) LIKE LOWER(:search) OR ' +
          'LOWER(uploader.email) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    const [documents, total] = await query
      .orderBy('document.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} document(s)`,
      documents,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async deleteAssetDocument(
    userId: number,
    siteId: number,
    assetId: number,
    documentId: number,
  ) {
    await this.canUpdate(userId, siteId);

    const document = await this.assetDocumentRepository.findOne({
      where: { id: documentId, assetId },
    });

    if (!document) {
      throw new NotFoundException('Document not found');
    }

    const documentName = document.name;
    await this.assetDocumentRepository.remove(document);

    await this.createAuditLog(
      assetId,
      AuditActionType.DOCUMENT_REMOVED,
      userId,
      `Document "${documentName}" removed`,
    );

    await this.cacheService.delPattern(`asset:${assetId}:documents:*`);

    return { message: 'Document deleted successfully' };
  }

  async getAssetAuditLogs(
    userId: number,
    siteId: number,
    assetId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    actionType?: AuditActionType,
  ) {
    const isOperator = await this.permissionService.isOperatorOrAbove(
      userId,
      siteId,
    );
    if (!isOperator) {
      throw new ForbiddenException(
        'Only admin or operator users can view audit logs',
      );
    }

    const filterHash = this.generateAuditFilterHash(search, actionType);
    const cacheKey = ASSET_CACHE_KEYS.ASSET_AUDIT(
      assetId,
      page,
      limit,
      filterHash,
    );

    const cached = await this.cacheService.get<AuditLogsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const asset = await this.assetRepository.findOne({
      where: { id: assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .where('log.assetId = :assetId', { assetId });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    const [logs, total] = await query
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} audit log(s)`,
      logs: logs.map((log) => ({
        id: log.id,
        date: log.createdAt,
        user: {
          id: log.user.id,
          name: log.user.name,
          email: log.user.email,
          profilePicture: log.user.profilePicture,
        },
        actionType: log.actionType,
        description: log.description,
        oldValue: log.oldValue,
        newValue: log.newValue,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getAllAuditLogs(
    userId: number,
    siteId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
    actionType?: AuditActionType,
  ) {
    const isOperator = await this.permissionService.isOperatorOrAbove(
      userId,
      siteId,
    );
    if (!isOperator) {
      throw new ForbiddenException(
        'Only admin or operator users can view audit logs',
      );
    }

    const filterHash = this.generateAuditFilterHash(search, actionType);
    const cacheKey = ASSET_CACHE_KEYS.SITE_AUDIT(
      siteId,
      page,
      limit,
      filterHash,
    );

    const cached = await this.cacheService.get<SiteAuditLogsResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    let query = this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.asset', 'asset')
      .where('asset.siteId = :siteId', { siteId });

    if (actionType) {
      query = query.andWhere('log.actionType = :actionType', { actionType });
    }

    if (search) {
      query = query.andWhere(
        '(LOWER(log.description) LIKE LOWER(:search) OR ' +
          'LOWER(log.actionType) LIKE LOWER(:search) OR ' +
          'LOWER(user.name) LIKE LOWER(:search) OR ' +
          'LOWER(user.email) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    const [logs, total] = await query
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} audit log(s)`,
      logs: logs.map((log) => ({
        id: log.id,
        date: log.createdAt,
        assetId: log.assetId,
        assetName: log.asset?.name,
        user: {
          id: log.user.id,
          name: log.user.name,
          email: log.user.email,
          profilePicture: log.user.profilePicture,
        },
        actionType: log.actionType,
        description: log.description,
        oldValue: log.oldValue,
        newValue: log.newValue,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getAllAssetUpdates(
    userId: number,
    siteId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
  ) {
    await this.canRead(userId, siteId);

    const cacheKey = ASSET_CACHE_KEYS.SITE_UPDATES(siteId, page, limit, search);
    const cached = await this.cacheService.get<SiteUpdatesResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const skip = (page - 1) * limit;

    let query = this.assetUpdateRepository
      .createQueryBuilder('update')
      .leftJoinAndSelect('update.creator', 'creator')
      .leftJoinAndSelect('update.asset', 'asset')
      .where('asset.siteId = :siteId', { siteId });

    if (search) {
      query = query.andWhere(
        '(LOWER(update.content) LIKE LOWER(:search) OR ' +
          'LOWER(creator.name) LIKE LOWER(:search) OR ' +
          'LOWER(creator.email) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    const [updates, total] = await query
      .orderBy('update.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} update(s)`,
      updates: updates.map((update) => ({
        id: update.id,
        assetId: update.assetId,
        assetName: update.asset?.name,
        content: update.content,
        createdAt: update.createdAt,
        creator: {
          id: update.creator.id,
          name: update.creator.name,
          email: update.creator.email,
        },
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getAssetIssues(
    userId: number,
    siteId: number,
    filterDto: AssetIssueFilterDto,
  ) {
    await this.canRead(userId, siteId);

    const page = filterDto.page || 1;
    const limit = Math.min(filterDto.limit || 10, 100);

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const filterHash = this.generateIssueFilterHash(filterDto);
    const cacheKey = ASSET_CACHE_KEYS.SITE_ISSUES(
      siteId,
      page,
      limit,
      filterHash,
    );

    const cached = await this.cacheService.get<AssetIssuesResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * limit;

    let query = this.assetIssueRepository
      .createQueryBuilder('issue')
      .leftJoinAndSelect('issue.asset', 'asset')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.department', 'department')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.maintainedBy', 'maintainedBy')
      .leftJoinAndSelect('issue.reporter', 'reporter')
      .where('asset.siteId = :siteId', { siteId })
      .andWhere('issue.isActive = :isActive', { isActive: true });

    if (filterDto.search) {
      query = query.andWhere(
        '(LOWER(issue.name) LIKE LOWER(:search) OR ' +
          'LOWER(asset.name) LIKE LOWER(:search) OR ' +
          'LOWER(asset.assetTagId) LIKE LOWER(:search))',
        { search: `%${filterDto.search}%` },
      );
    }

    if (filterDto.assetId) {
      query = query.andWhere('issue.assetId = :assetId', {
        assetId: filterDto.assetId,
      });
    }

    if (filterDto.status) {
      query = query.andWhere('issue.status = :status', {
        status: filterDto.status,
      });
    }

    if (filterDto.reportedBy) {
      query = query.andWhere('issue.reportedBy = :reportedBy', {
        reportedBy: filterDto.reportedBy,
      });
    }

    if (filterDto.maintainedBy) {
      query = query.andWhere('asset.maintainedById = :maintainedBy', {
        maintainedBy: filterDto.maintainedBy,
      });
    }

    if (filterDto.criticalityId) {
      query = query.andWhere('asset.criticalityId = :criticalityId', {
        criticalityId: filterDto.criticalityId,
      });
    }

    if (filterDto.departmentId) {
      query = query.andWhere('asset.departmentId = :departmentId', {
        departmentId: filterDto.departmentId,
      });
    }

    if (filterDto.locationId) {
      query = query.andWhere('asset.locationId = :locationId', {
        locationId: filterDto.locationId,
      });
    }

    const [issues, total] = await query
      .orderBy('issue.createdAt', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const formattedIssues = issues.map((issue) =>
      this.formatIssueResponse(issue),
    );

    const totalPages = Math.ceil(total / limit);

    const response = {
      message: `Found ${total} issue(s)`,
      issues: formattedIssues,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getAssetIssueDetails(userId: number, siteId: number, issueId: number) {
    await this.canRead(userId, siteId);

    const issue = await this.assetIssueRepository.findOne({
      where: { id: issueId, isActive: true },
      relations: [
        'asset',
        'asset.criticality',
        'asset.department',
        'asset.location',
        'asset.maintainedBy',
        'reporter',
        'creator',
        'updater',
      ],
    });

    if (!issue) {
      throw new NotFoundException('Issue not found');
    }

    if (issue.asset.siteId !== siteId) {
      throw new ForbiddenException('Issue does not belong to this site');
    }

    return this.formatIssueResponse(issue);
  }

  async deleteAssetIssue(userId: number, siteId: number, issueId: number) {
    await this.canDelete(userId, siteId);

    const issue = await this.assetIssueRepository.findOne({
      where: { id: issueId, isActive: true },
      relations: ['asset'],
    });

    if (!issue) {
      throw new NotFoundException('Issue not found');
    }

    if (issue.asset.siteId !== siteId) {
      throw new ForbiddenException('Issue does not belong to this site');
    }

    issue.isActive = false;
    issue.updatedBy = userId;
    await this.assetIssueRepository.save(issue);

    await this.createAuditLog(
      issue.assetId,
      AuditActionType.ASSET_UPDATED,
      userId,
      `Issue "${issue.name}" deleted`,
    );

    await Promise.all([
      this.cacheService.delPattern(`site:${siteId}:issues:*`),
      this.invalidateDepartmentIssueCaches(issue.assetId, siteId),
    ]);

    return { message: 'Issue deleted successfully' };
  }

  async createAssetIssue(
    userId: number,
    siteId: number,
    createIssueDto: CreateAssetIssueDto,
    reportedBy: number = userId,
  ) {
    await this.canRead(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: createIssueDto.assetId, siteId, isActive: true },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const reporter = await this.userRepository.findOne({
      where: { id: reportedBy },
    });

    if (!reporter) {
      throw new NotFoundException('Reporter user not found');
    }

    if (createIssueDto.maintainedBy) {
      const maintainer = await this.userRepository.findOne({
        where: { id: createIssueDto.maintainedBy },
      });

      if (!maintainer) {
        throw new NotFoundException('Maintainer user not found');
      }
    }

    const issue = this.assetIssueRepository.create({
      name: createIssueDto.name,
      assetId: createIssueDto.assetId,
      reportedBy,
      reportedDate: createIssueDto.reportedDate,
      description: createIssueDto.description || null,
      imagePaths: createIssueDto.imagePaths || null,
      maintainedBy: createIssueDto.maintainedBy || null,
      status: createIssueDto.status || IssueStatus.REPORTED,
      createdBy: userId,
    });

    await this.assetIssueRepository.save(issue);

    await this.createAuditLog(
      asset.id,
      AuditActionType.ASSET_UPDATED,
      userId,
      `Issue "${issue.name}" reported`,
    );

    await Promise.all([
      this.cacheService.delPattern(`site:${siteId}:issues:*`),
      this.invalidateDepartmentIssueCaches(createIssueDto.assetId, siteId),
    ]);

    const fullIssue = await this.assetIssueRepository.findOne({
      where: { id: issue.id },
      relations: [
        'asset',
        'asset.criticality',
        'asset.department',
        'asset.location',
        'reporter',
        'maintainer',
        'creator',
      ],
    });

    return {
      message: 'Issue created successfully',
      issue: this.formatIssueResponse(fullIssue!),
    };
  }

  async updateAssetIssue(
    userId: number,
    siteId: number,
    issueId: number,
    updateIssueDto: UpdateAssetIssueDto,
  ) {
    await this.canUpdate(userId, siteId);

    const issue = await this.assetIssueRepository.findOne({
      where: { id: issueId, isActive: true },
      relations: ['asset'],
    });

    if (!issue) {
      throw new NotFoundException('Issue not found');
    }

    if (issue.asset.siteId !== siteId) {
      throw new ForbiddenException('Issue does not belong to this site');
    }

    const oldValues: string[] = [];
    const newValues: string[] = [];

    if (
      updateIssueDto.name !== undefined &&
      updateIssueDto.name !== issue.name
    ) {
      oldValues.push(`name: ${issue.name}`);
      newValues.push(`name: ${updateIssueDto.name}`);
      issue.name = updateIssueDto.name;
    }

    if (updateIssueDto.description !== undefined) {
      oldValues.push(`description: ${issue.description || 'null'}`);
      newValues.push(`description: ${updateIssueDto.description || 'null'}`);
      issue.description = updateIssueDto.description || null;
    }

    if (updateIssueDto.imagePaths !== undefined) {
      oldValues.push(`imagePaths: ${JSON.stringify(issue.imagePaths || [])}`);
      newValues.push(
        `imagePaths: ${JSON.stringify(updateIssueDto.imagePaths || [])}`,
      );
      issue.imagePaths = updateIssueDto.imagePaths || null;
    }

    if (updateIssueDto.reportedDate !== undefined) {
      oldValues.push(`reportedDate: ${issue.reportedDate.toISOString()}`);
      newValues.push(
        `reportedDate: ${new Date(updateIssueDto.reportedDate).toISOString()}`,
      );
      issue.reportedDate = new Date(updateIssueDto.reportedDate);
    }

    if (updateIssueDto.reportedBy !== undefined) {
      if (updateIssueDto.reportedBy === null) {
        throw new BadRequestException('Reporter (reportedBy) cannot be null');
      }
      const reporter = await this.userRepository.findOne({
        where: { id: updateIssueDto.reportedBy },
      });
      if (!reporter) {
        throw new NotFoundException('Reporter user not found');
      }
      oldValues.push(`reportedBy: ${issue.reportedBy}`);
      newValues.push(`reportedBy: ${updateIssueDto.reportedBy}`);
      issue.reportedBy = updateIssueDto.reportedBy;
    }

    if (updateIssueDto.maintainedBy !== undefined) {
      if (updateIssueDto.maintainedBy !== null) {
        const maintainer = await this.userRepository.findOne({
          where: { id: updateIssueDto.maintainedBy },
        });
        if (!maintainer) {
          throw new NotFoundException('Maintainer user not found');
        }
      }
      oldValues.push(`maintainedBy: ${issue.maintainedBy || 'null'}`);
      newValues.push(`maintainedBy: ${updateIssueDto.maintainedBy || 'null'}`);
      issue.maintainedBy = updateIssueDto.maintainedBy || null;
    }

    if (
      updateIssueDto.status !== undefined &&
      updateIssueDto.status !== issue.status
    ) {
      oldValues.push(`status: ${issue.status}`);
      newValues.push(`status: ${updateIssueDto.status}`);
      issue.status = updateIssueDto.status;
    }

    issue.updatedBy = userId;
    await this.assetIssueRepository.save(issue);

    if (oldValues.length > 0) {
      await this.createAuditLog(
        issue.assetId,
        AuditActionType.ASSET_UPDATED,
        userId,
        `Issue "${issue.name}" updated`,
        oldValues.join(', '),
        newValues.join(', '),
      );
    }

    await Promise.all([
      this.cacheService.delPattern(`site:${siteId}:issues:*`),
      this.invalidateDepartmentIssueCaches(issue.assetId, siteId),
    ]);

    return {
      message: 'Issue updated successfully',
      issue: await this.getAssetIssueDetails(userId, siteId, issueId),
    };
  }

  private generateFilterHash(filterDto: AssetFilterDto): string {
    const filters = [
      filterDto.search || '',
      filterDto.categoryId || '',
      filterDto.healthStatusId || '',
      filterDto.complianceStatusId || '',
      filterDto.assetStateId || '',
      filterDto.criticalityId || '',
      filterDto.departmentId || '',
      filterDto.locationId || '',
      filterDto.assignedToId || '',
      filterDto.maintainedById || '',
      filterDto.maintenanceUpToDate !== undefined
        ? filterDto.maintenanceUpToDate
        : '',
    ].join(':');

    return createHash('md5').update(filters).digest('hex');
  }

  private generateAuditFilterHash(
    search?: string,
    actionType?: AuditActionType,
  ): string {
    const filters = [search || '', actionType || ''].join(':');
    return createHash('md5').update(filters).digest('hex');
  }

  private generateIssueFilterHash(filterDto: AssetIssueFilterDto): string {
    const filters = [
      filterDto.search || '',
      filterDto.assetId || '',
      filterDto.status || '',
      filterDto.reportedBy || '',
      filterDto.maintainedBy || '',
      filterDto.criticalityId || '',
      filterDto.departmentId || '',
      filterDto.locationId || '',
    ].join(':');

    return createHash('md5').update(filters).digest('hex');
  }

  private formatIssueResponse(issue: AssetIssue) {
    return {
      id: issue.id,
      name: issue.name,
      description: issue.description,
      imagePaths: issue.imagePaths || [],
      reportedDate: issue.reportedDate,
      status: issue.status,
      asset: {
        id: issue.asset.id,
        name: issue.asset.name,
        assetTagId: issue.asset.assetTagId,
        criticality: issue.asset.criticality,
        department: issue.asset.department,
        location: issue.asset.location,
        maintainedBy: issue.asset.maintainedBy
          ? {
              id: issue.asset.maintainedBy.id,
              name: issue.asset.maintainedBy.name,
              email: issue.asset.maintainedBy.email,
              profilePicture: issue.asset.maintainedBy.profilePicture,
            }
          : null,
      },
      reporter: issue.reporter
        ? {
            id: issue.reporter.id,
            name: issue.reporter.name,
            email: issue.reporter.email,
            profilePicture: issue.reporter.profilePicture,
          }
        : null,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
    };
  }
}
