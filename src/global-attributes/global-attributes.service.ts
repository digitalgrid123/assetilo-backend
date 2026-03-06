import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, In } from 'typeorm';
import { Location } from './entities/location.entity';
import { ComplianceStatus } from './entities/compliance-status.entity';
import { AssetState } from './entities/asset-state.entity';
import { Criticality } from './entities/criticality.entity';
import { Category } from './entities/category.entity';
import { Department } from './entities/department.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import {
  InvitationStatus,
  SiteMember,
  SiteMemberRole,
} from '../organization/entities/site-member.entity';
import { DefaultAttributesSeeder } from './services/default-attributes.seeder';
import { HealthStatus } from './entities/health-status.entity';
import { CacheService } from '../cache/cache.service';
import { Asset } from '../asset/entities/asset.entity';
import { PermissionService } from '../shared/services/permission.service';

enum AttributeType {
  LOCATION = 'LOCATION',
  COMPLIANCE_STATUS = 'COMPLIANCE_STATUS',
  HEALTH_STATUS = 'HEALTH_STATUS',
  ASSET_STATE = 'ASSET_STATE',
  CRITICALITY = 'CRITICALITY',
  CATEGORY = 'CATEGORY',
  DEPARTMENT = 'DEPARTMENT',
}

interface CreateLocationDto {
  name: string;
  siteIds: number[];
}

interface UpdateLocationDto {
  name?: string;
  siteIds?: number[];
}

interface CreateComplianceStatusDto {
  name: string;
  description?: string;
  siteIds: number[];
}

interface UpdateComplianceStatusDto {
  name?: string;
  description?: string;
  siteIds?: number[];
}

interface CreateHealthStatusDto {
  name: string;
  color?: string;
  description?: string;
  siteIds: number[];
}

interface UpdateHealthStatusDto {
  name?: string;
  color?: string;
  description?: string;
  siteIds?: number[];
}

interface CreateAssetStateDto {
  name: string;
  description?: string;
  siteIds: number[];
}

interface UpdateAssetStateDto {
  name?: string;
  description?: string;
  siteIds?: number[];
}

interface CreateCriticalityDto {
  name: string;
  level?: number;
  description?: string;
  siteIds: number[];
}

interface UpdateCriticalityDto {
  name?: string;
  level?: number;
  description?: string;
  siteIds?: number[];
}

interface CreateCategoryDto {
  name: string;
  description?: string;
  siteIds: number[];
}

interface UpdateCategoryDto {
  name?: string;
  description?: string;
  siteIds?: number[];
}

interface CreateDepartmentDto {
  name: string;
  description?: string;
  siteIds: number[];
}

interface UpdateDepartmentDto {
  name?: string;
  description?: string;
  siteIds?: number[];
}

export interface PaginatedResponse<T> {
  message: string;
  data: T[];
  pagination?: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface AllAttributesResponse {
  message: string;
  data: {
    locations: Location[];
    complianceStatuses: ComplianceStatus[];
    healthStatuses: HealthStatus[];
    assetStates: AssetState[];
    criticalities: Criticality[];
    categories: Category[];
    departments: Department[];
  };
}

interface PaginationDto {
  page?: number;
  limit?: number;
  search?: string;
}

@Injectable()
export class GlobalAttributesService {
  constructor(
    @InjectRepository(Location)
    private locationRepository: Repository<Location>,
    @InjectRepository(ComplianceStatus)
    private complianceStatusRepository: Repository<ComplianceStatus>,
    @InjectRepository(HealthStatus)
    private healthStatusRepository: Repository<HealthStatus>,
    @InjectRepository(AssetState)
    private assetStateRepository: Repository<AssetState>,
    @InjectRepository(Criticality)
    private criticalityRepository: Repository<Criticality>,
    @InjectRepository(Category)
    private categoryRepository: Repository<Category>,
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Asset) // <-- ADD THIS
    private assetRepository: Repository<Asset>,
    private defaultAttributesSeeder: DefaultAttributesSeeder,
    private readonly cacheService: CacheService,
    private permissionService: PermissionService,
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
      relations: ['site', 'site.organization'],
    });

    if (!member) {
      throw new ForbiddenException('User is not a member of this site');
    }

    return member.role;
  }

  private async validateUserAccessToSites(
    userId: number,
    siteIds: number[],
  ): Promise<void> {
    if (!siteIds || siteIds.length === 0) {
      throw new BadRequestException('At least one site must be selected');
    }

    const roleChecks = await Promise.all(
      siteIds.map((siteId) => this.checkUserRole(userId, siteId)),
    );

    const invalidIndices = roleChecks
      .map((role, index) => ({
        role,
        siteId: siteIds[index],
      }))
      .filter(
        ({ role }) =>
          role !== SiteMemberRole.SUPERADMIN &&
          role !== SiteMemberRole.SITE_ADMIN,
      )
      .map(({ siteId }) => siteId);

    if (invalidIndices.length > 0) {
      throw new ForbiddenException(
        `User does not have admin access to sites: ${invalidIndices.join(', ')}`,
      );
    }
  }

  private validatePagination(page?: number, limit?: number): void {
    if (page !== undefined && page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }
    if (limit !== undefined && (limit < 1 || limit > 100)) {
      throw new BadRequestException('Limit must be between 1 and 100');
    }
  }

  private createPaginatedResponse<T>(
    data: T[],
    total: number,
    page: number | undefined,
    limit: number | undefined,
    message: string,
  ): PaginatedResponse<T> {
    if (page === undefined || limit === undefined) {
      return { message, data };
    }

    const totalPages = Math.ceil(total / limit);
    return {
      message,
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  private buildSearchWhere(search?: string) {
    if (!search || search.trim() === '') {
      return {};
    }
    return { name: ILike(`%${search}%`) };
  }

  private async generateSystemCode(
    siteId: number,
    attributeType: AttributeType,
  ): Promise<string> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const orgInitials = site.organization.name
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 2)
      .toUpperCase();

    const typePrefix = this.getAttributeTypePrefix(attributeType);

    let counter = 1;
    let systemCode = `${orgInitials}-${typePrefix}-${counter}`;

    let exists = true;
    const repository = this.getRepositoryByType(attributeType);

    while (exists) {
      const found = await repository.findOne({ where: { systemCode } });
      exists = !!found;

      if (exists) {
        counter++;
        systemCode = `${orgInitials}-${typePrefix}-${counter}`;
      }
    }

    return systemCode;
  }

  private getAttributeTypePrefix(type: AttributeType): string {
    const prefixes = {
      [AttributeType.LOCATION]: 'LOC',
      [AttributeType.COMPLIANCE_STATUS]: 'CS',
      [AttributeType.HEALTH_STATUS]: 'HS',
      [AttributeType.ASSET_STATE]: 'AS',
      [AttributeType.CRITICALITY]: 'CR',
      [AttributeType.CATEGORY]: 'CAT',
      [AttributeType.DEPARTMENT]: 'DEPT',
    };
    return prefixes[type];
  }

  private getRepositoryByType(
    type: AttributeType,
  ): Repository<
    | Location
    | ComplianceStatus
    | HealthStatus
    | AssetState
    | Criticality
    | Category
    | Department
  > {
    const repos = {
      [AttributeType.LOCATION]: this.locationRepository,
      [AttributeType.COMPLIANCE_STATUS]: this.complianceStatusRepository,
      [AttributeType.HEALTH_STATUS]: this.healthStatusRepository,
      [AttributeType.ASSET_STATE]: this.assetStateRepository,
      [AttributeType.CRITICALITY]: this.criticalityRepository,
      [AttributeType.CATEGORY]: this.categoryRepository,
      [AttributeType.DEPARTMENT]: this.departmentRepository,
    };
    return repos[type];
  }

  // ===== GET ALL ATTRIBUTES (CONSOLIDATED ENDPOINT) =====
  async getAllAttributes(
    userId: number,
    siteId: number,
    paginationDto?: PaginationDto,
  ): Promise<AllAttributesResponse> {
    await this.permissionService.checkUserRole(userId, siteId);

    const searchWhere = this.buildSearchWhere(paginationDto?.search);

    const [
      locations,
      complianceStatuses,
      healthStatuses,
      assetStates,
      criticalities,
      categories,
      departments,
    ] = await Promise.all([
      this.locationRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
      this.complianceStatusRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
      this.healthStatusRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
      this.assetStateRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
      this.criticalityRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { level: 'ASC' },
        take: 1000,
      }),
      this.categoryRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
      this.departmentRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        take: 1000,
      }),
    ]);

    return {
      message: 'All attributes retrieved successfully',
      data: {
        locations,
        complianceStatuses,
        healthStatuses,
        assetStates,
        criticalities,
        categories,
        departments,
      },
    };
  }

  // ===== LOCATIONS =====
  async createLocation(userId: number, createLocationDto: CreateLocationDto) {
    await this.validateUserAccessToSites(userId, createLocationDto.siteIds);

    const sites = await this.siteRepository.find({
      where: { id: In(createLocationDto.siteIds) },
      relations: ['organization'],
    });

    if (sites.length !== createLocationDto.siteIds.length) {
      const foundIds = sites.map((s) => s.id);
      const missingIds = createLocationDto.siteIds.filter(
        (id) => !foundIds.includes(id),
      );
      throw new NotFoundException(`Sites not found: ${missingIds.join(', ')}`);
    }

    const existingLocations = await this.locationRepository.find({
      where: {
        siteId: In(createLocationDto.siteIds),
        name: createLocationDto.name,
      },
    });

    if (existingLocations.length > 0) {
      const siteIds = existingLocations.map((l) => l.siteId).join(', ');
      throw new ConflictException(
        `Location with name "${createLocationDto.name}" already exists in sites: ${siteIds}`,
      );
    }

    const locationPromises = sites.map(async (site) => {
      const systemCode = await this.generateSystemCode(
        site.id,
        AttributeType.LOCATION,
      );

      return this.locationRepository.create({
        name: createLocationDto.name,
        systemCode,
        siteId: site.id,
        organizationId: site.organizationId,
        createdBy: userId,
      });
    });

    const locationsToSave = await Promise.all(locationPromises);

    const createdLocations =
      await this.locationRepository.save(locationsToSave);

    return {
      message: `Location created successfully in ${createdLocations.length} site(s)`,
      locations: createdLocations,
    };
  }

  async getLocations(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const locations = await this.locationRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        locations,
        locations.length,
        undefined,
        undefined,
        `Found ${locations.length} location(s)`,
      );
    }

    const [locations, total] = await this.locationRepository.findAndCount({
      where: { siteId, isActive: true, ...searchWhere },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return this.createPaginatedResponse(
      locations,
      total,
      page,
      limit,
      `Found ${total} location(s)`,
    );
  }

  async updateLocation(
    userId: number,
    siteId: number,
    locationId: number,
    updateLocationDto: UpdateLocationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const location = await this.locationRepository.findOne({
      where: { id: locationId, siteId },
    });

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    if (updateLocationDto.name && updateLocationDto.name !== location.name) {
      const existing = await this.locationRepository.findOne({
        where: { siteId, name: updateLocationDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Location with name "${updateLocationDto.name}" already exists`,
        );
      }
      location.name = updateLocationDto.name;
    }

    location.updatedBy = userId;
    await this.locationRepository.save(location);

    return { message: 'Location updated successfully', location };
  }

  async deleteLocation(userId: number, siteId: number, locationId: number) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const location = await this.locationRepository.findOne({
      where: { id: locationId, siteId },
    });

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    // Check if any assets reference this location
    const assetCount = await this.assetRepository.count({
      where: { locationId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this location because ${assetCount} asset(s) are currently assigned to it. Please reassign them first.`,
      );
    }

    await this.locationRepository.remove(location);

    return { message: 'Location deleted successfully' };
  }

  // ===== COMPLIANCE STATUS =====
  async createComplianceStatus(
    userId: number,
    createDto: CreateComplianceStatusDto,
  ) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdStatuses: ComplianceStatus[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) {
        throw new NotFoundException(`Site ${siteId} not found`);
      }

      const existing = await this.complianceStatusRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Compliance status with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.COMPLIANCE_STATUS,
      );

      const status = this.complianceStatusRepository.create({
        name: createDto.name,
        description: createDto.description,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
      });

      await this.complianceStatusRepository.save(status);
      createdStatuses.push(status);
    }

    return {
      message: `Compliance status created successfully in ${createdStatuses.length} site(s)`,
      complianceStatuses: createdStatuses,
    };
  }

  async getComplianceStatuses(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const statuses = await this.complianceStatusRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        statuses,
        statuses.length,
        undefined,
        undefined,
        `Found ${statuses.length} compliance status(es)`,
      );
    }

    const [statuses, total] =
      await this.complianceStatusRepository.findAndCount({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    return this.createPaginatedResponse(
      statuses,
      total,
      page,
      limit,
      `Found ${total} compliance status(es)`,
    );
  }

  async updateComplianceStatus(
    userId: number,
    siteId: number,
    statusId: number,
    updateDto: UpdateComplianceStatusDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const status = await this.complianceStatusRepository.findOne({
      where: { id: statusId, siteId },
    });

    if (!status) {
      throw new NotFoundException('Compliance status not found');
    }

    if (updateDto.name && updateDto.name !== status.name) {
      const existing = await this.complianceStatusRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Compliance status with name "${updateDto.name}" already exists`,
        );
      }
      status.name = updateDto.name;
    }

    if (updateDto.description !== undefined) {
      status.description = updateDto.description || null;
    }

    status.updatedBy = userId;
    await this.complianceStatusRepository.save(status);

    return {
      message: 'Compliance status updated successfully',
      complianceStatus: status,
    };
  }

  async deleteComplianceStatus(
    userId: number,
    siteId: number,
    statusId: number,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const status = await this.complianceStatusRepository.findOne({
      where: { id: statusId, siteId },
    });

    if (!status) {
      throw new NotFoundException('Compliance status not found');
    }

    // Check if any assets reference this compliance status
    const assetCount = await this.assetRepository.count({
      where: { complianceStatusId: statusId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this compliance status because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.complianceStatusRepository.remove(status);

    return { message: 'Compliance status deleted successfully' };
  }

  // ===== HEALTH STATUS =====
  async createHealthStatus(userId: number, createDto: CreateHealthStatusDto) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdHealthStatuses: HealthStatus[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) {
        throw new NotFoundException(`Site ${siteId} not found`);
      }

      const existing = await this.healthStatusRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Health status with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.HEALTH_STATUS,
      );

      const healthStatus = this.healthStatusRepository.create({
        name: createDto.name,
        color: createDto.color,
        description: createDto.description,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
      });

      const savedHealthStatus =
        await this.healthStatusRepository.save(healthStatus);
      createdHealthStatuses.push(savedHealthStatus);
    }

    return {
      message: `Health status created successfully in ${createdHealthStatuses.length} site(s)`,
      healthStatuses: createdHealthStatuses,
    };
  }

  async getHealthStatuses(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const healthStatuses = await this.healthStatusRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        healthStatuses,
        healthStatuses.length,
        undefined,
        undefined,
        `Found ${healthStatuses.length} health status(es)`,
      );
    }

    const [healthStatuses, total] =
      await this.healthStatusRepository.findAndCount({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    return this.createPaginatedResponse(
      healthStatuses,
      total,
      page,
      limit,
      `Found ${total} health status(es)`,
    );
  }

  async updateHealthStatus(
    userId: number,
    siteId: number,
    statusId: number,
    updateDto: UpdateHealthStatusDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const healthStatus = await this.healthStatusRepository.findOne({
      where: { id: statusId, siteId },
    });

    if (!healthStatus) {
      throw new NotFoundException('Health status not found');
    }

    if (updateDto.name && updateDto.name !== healthStatus.name) {
      const existing = await this.healthStatusRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Health status with name "${updateDto.name}" already exists`,
        );
      }
      healthStatus.name = updateDto.name;
    }

    if (updateDto.color !== undefined)
      healthStatus.color = updateDto.color || null;
    if (updateDto.description !== undefined)
      healthStatus.description = updateDto.description || null;

    healthStatus.updatedBy = userId;
    await this.healthStatusRepository.save(healthStatus);

    return { message: 'Health status updated successfully', healthStatus };
  }

  async deleteHealthStatus(userId: number, siteId: number, statusId: number) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const healthStatus = await this.healthStatusRepository.findOne({
      where: { id: statusId, siteId },
    });

    if (!healthStatus) {
      throw new NotFoundException('Health status not found');
    }

    // Check if any assets reference this health status
    const assetCount = await this.assetRepository.count({
      where: { healthStatusId: statusId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this health status because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.healthStatusRepository.remove(healthStatus);

    return { message: 'Health status deleted successfully' };
  }

  // ===== ASSET STATE =====
  async createAssetState(userId: number, createDto: CreateAssetStateDto) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdStates: AssetState[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) throw new NotFoundException(`Site ${siteId} not found`);

      const existing = await this.assetStateRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Asset state with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.ASSET_STATE,
      );

      const state = this.assetStateRepository.create({
        name: createDto.name,
        description: createDto.description,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
        isDefault: false,
      });

      await this.assetStateRepository.save(state);
      createdStates.push(state);
    }

    return {
      message: `Asset state created successfully in ${createdStates.length} site(s)`,
      assetStates: createdStates,
    };
  }

  async getAssetStates(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const states = await this.assetStateRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        states,
        states.length,
        undefined,
        undefined,
        `Found ${states.length} asset state(s)`,
      );
    }

    const [states, total] = await this.assetStateRepository.findAndCount({
      where: { siteId, isActive: true, ...searchWhere },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return this.createPaginatedResponse(
      states,
      total,
      page,
      limit,
      `Found ${total} asset state(s)`,
    );
  }

  async updateAssetState(
    userId: number,
    siteId: number,
    stateId: number,
    updateDto: UpdateAssetStateDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const state = await this.assetStateRepository.findOne({
      where: { id: stateId, siteId },
    });

    if (!state) throw new NotFoundException('Asset state not found');

    if (state.isDefault) {
      throw new ForbiddenException('Default asset states cannot be edited');
    }

    if (updateDto.name && updateDto.name !== state.name) {
      const existing = await this.assetStateRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Asset state with name "${updateDto.name}" already exists`,
        );
      }
      state.name = updateDto.name;
    }

    if (updateDto.description !== undefined)
      state.description = updateDto.description || null;

    state.updatedBy = userId;
    await this.assetStateRepository.save(state);

    return { message: 'Asset state updated successfully', assetState: state };
  }

  async deleteAssetState(userId: number, siteId: number, stateId: number) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const state = await this.assetStateRepository.findOne({
      where: { id: stateId, siteId },
    });

    if (!state) throw new NotFoundException('Asset state not found');

    if (state.isDefault) {
      throw new ForbiddenException('Default asset states cannot be deleted');
    }

    // Check if any assets reference this asset state
    const assetCount = await this.assetRepository.count({
      where: { assetStateId: stateId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this asset state because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.assetStateRepository.remove(state);
    return { message: 'Asset state deleted successfully' };
  }

  async toggleAssetStateVisibility(
    userId: number,
    siteId: number,
    stateId: number,
    isHidden: boolean,
  ): Promise<AssetState> {
    const state = await this.assetStateRepository.findOne({
      where: { id: stateId, siteId },
    });

    if (!state) throw new NotFoundException('Asset state not found');
    if (!state.isDefault)
      throw new ForbiddenException('Only default states can be toggled');

    state.isHidden = isHidden;
    const updated = await this.assetStateRepository.save(state);

    await this.cacheService.del(`insight:dashboard:site:${siteId}`);
    await this.cacheService.delPattern(`insight:trend:*:${siteId}:*`);

    const site = await this.siteRepository.findOne({ where: { id: siteId } });
    if (site?.organizationId) {
      await this.cacheService.del(
        `insight:dashboard:global:${site.organizationId}`,
      );
      await this.cacheService.delPattern(
        `insight:trend:global:*:${site.organizationId}:*`,
      );
    }

    return updated;
  }

  // ===== CRITICALITY =====
  async createCriticality(userId: number, createDto: CreateCriticalityDto) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdCriticalities: Criticality[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) throw new NotFoundException(`Site ${siteId} not found`);

      const existing = await this.criticalityRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Criticality with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.CRITICALITY,
      );

      const criticality = this.criticalityRepository.create({
        name: createDto.name,
        level: createDto.level,
        description: createDto.description,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
      });

      await this.criticalityRepository.save(criticality);
      createdCriticalities.push(criticality);
    }

    return {
      message: `Criticality created successfully in ${createdCriticalities.length} site(s)`,
      criticalities: createdCriticalities,
    };
  }

  async getCriticalities(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const criticalities = await this.criticalityRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { level: 'ASC' },
      });

      return this.createPaginatedResponse(
        criticalities,
        criticalities.length,
        undefined,
        undefined,
        `Found ${criticalities.length} criticality(ies)`,
      );
    }

    const [criticalities, total] =
      await this.criticalityRepository.findAndCount({
        where: { siteId, isActive: true, ...searchWhere },
        order: { level: 'ASC' },
        skip: (page - 1) * limit,
        take: limit,
      });

    return this.createPaginatedResponse(
      criticalities,
      total,
      page,
      limit,
      `Found ${total} criticality(ies)`,
    );
  }

  async updateCriticality(
    userId: number,
    siteId: number,
    criticalityId: number,
    updateDto: UpdateCriticalityDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const criticality = await this.criticalityRepository.findOne({
      where: { id: criticalityId, siteId },
    });

    if (!criticality) throw new NotFoundException('Criticality not found');

    if (updateDto.name && updateDto.name !== criticality.name) {
      const existing = await this.criticalityRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Criticality with name "${updateDto.name}" already exists`,
        );
      }
      criticality.name = updateDto.name;
    }

    if (updateDto.level !== undefined)
      criticality.level = updateDto.level || null;
    if (updateDto.description !== undefined)
      criticality.description = updateDto.description || null;

    criticality.updatedBy = userId;
    await this.criticalityRepository.save(criticality);

    return { message: 'Criticality updated successfully', criticality };
  }

  async deleteCriticality(
    userId: number,
    siteId: number,
    criticalityId: number,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const criticality = await this.criticalityRepository.findOne({
      where: { id: criticalityId, siteId },
    });

    if (!criticality) throw new NotFoundException('Criticality not found');

    // Check if any assets reference this criticality
    const assetCount = await this.assetRepository.count({
      where: { criticalityId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this criticality because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.criticalityRepository.remove(criticality);

    return { message: 'Criticality deleted successfully' };
  }

  // ===== CATEGORY =====
  async createCategory(userId: number, createDto: CreateCategoryDto) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdCategories: Category[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) throw new NotFoundException(`Site ${siteId} not found`);

      const existing = await this.categoryRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Category with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.CATEGORY,
      );

      const category = this.categoryRepository.create({
        name: createDto.name,
        description: createDto.description,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
      });

      await this.categoryRepository.save(category);
      createdCategories.push(category);
    }

    return {
      message: `Category created successfully in ${createdCategories.length} site(s)`,
      categories: createdCategories,
    };
  }

  async getCategories(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const categories = await this.categoryRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        categories,
        categories.length,
        undefined,
        undefined,
        `Found ${categories.length} category(ies)`,
      );
    }

    const [categories, total] = await this.categoryRepository.findAndCount({
      where: { siteId, isActive: true, ...searchWhere },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return this.createPaginatedResponse(
      categories,
      total,
      page,
      limit,
      `Found ${total} category(ies)`,
    );
  }

  async updateCategory(
    userId: number,
    siteId: number,
    categoryId: number,
    updateDto: UpdateCategoryDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const category = await this.categoryRepository.findOne({
      where: { id: categoryId, siteId },
    });

    if (!category) throw new NotFoundException('Category not found');

    if (updateDto.name && updateDto.name !== category.name) {
      const existing = await this.categoryRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Category with name "${updateDto.name}" already exists`,
        );
      }
      category.name = updateDto.name;
    }

    if (updateDto.description !== undefined)
      category.description = updateDto.description || null;

    category.updatedBy = userId;
    await this.categoryRepository.save(category);

    return { message: 'Category updated successfully', category };
  }

  async deleteCategory(userId: number, siteId: number, categoryId: number) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const category = await this.categoryRepository.findOne({
      where: { id: categoryId, siteId },
    });

    if (!category) throw new NotFoundException('Category not found');

    // Check if any assets reference this category
    const assetCount = await this.assetRepository.count({
      where: { categoryId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this category because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.categoryRepository.remove(category);

    return { message: 'Category deleted successfully' };
  }

  // ===== DEPARTMENT =====
  async createDepartment(userId: number, createDto: CreateDepartmentDto) {
    await this.validateUserAccessToSites(userId, createDto.siteIds);

    const createdDepartments: Department[] = [];

    for (const siteId of createDto.siteIds) {
      const site = await this.siteRepository.findOne({
        where: { id: siteId },
        relations: ['organization'],
      });

      if (!site) throw new NotFoundException(`Site ${siteId} not found`);

      const existing = await this.departmentRepository.findOne({
        where: { siteId, name: createDto.name },
      });

      if (existing) {
        throw new ConflictException(
          `Department with name "${createDto.name}" already exists in site ${siteId}`,
        );
      }

      const systemCode = await this.generateSystemCode(
        siteId,
        AttributeType.DEPARTMENT,
      );

      const department = this.departmentRepository.create({
        name: createDto.name,
        description: createDto.description || null,
        systemCode,
        siteId,
        organizationId: site.organizationId,
        createdBy: userId,
      });

      await this.departmentRepository.save(department);
      createdDepartments.push(department);
    }

    return {
      message: `Department created successfully in ${createdDepartments.length} site(s)`,
      departments: createdDepartments,
    };
  }

  async getDepartments(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);

    const page = paginationDto.page;
    const limit = paginationDto.limit;
    const searchWhere = this.buildSearchWhere(paginationDto.search);

    this.validatePagination(page, limit);

    if (page === undefined || limit === undefined) {
      const departments = await this.departmentRepository.find({
        where: { siteId, isActive: true, ...searchWhere },
        order: { createdAt: 'DESC' },
      });

      return this.createPaginatedResponse(
        departments,
        departments.length,
        undefined,
        undefined,
        `Found ${departments.length} department(s)`,
      );
    }

    const [departments, total] = await this.departmentRepository.findAndCount({
      where: { siteId, isActive: true, ...searchWhere },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return this.createPaginatedResponse(
      departments,
      total,
      page,
      limit,
      `Found ${total} department(s)`,
    );
  }

  async updateDepartment(
    userId: number,
    siteId: number,
    departmentId: number,
    updateDto: UpdateDepartmentDto,
  ) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can update attributes');
    }

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId },
    });

    if (!department) throw new NotFoundException('Department not found');

    if (updateDto.name && updateDto.name !== department.name) {
      const existing = await this.departmentRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Department with name "${updateDto.name}" already exists`,
        );
      }
      department.name = updateDto.name;
    }

    if (updateDto.description !== undefined)
      department.description = updateDto.description || null;

    department.updatedBy = userId;
    await this.departmentRepository.save(department);

    return { message: 'Department updated successfully', department };
  }

  async deleteDepartment(userId: number, siteId: number, departmentId: number) {
    await this.permissionService.checkUserRole(userId, siteId);
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role !== SiteMemberRole.SUPERADMIN &&
      role !== SiteMemberRole.SITE_ADMIN
    ) {
      throw new ForbiddenException('Only admin users can delete attributes');
    }

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId },
    });

    if (!department) throw new NotFoundException('Department not found');

    // Check if any assets reference this department
    const assetCount = await this.assetRepository.count({
      where: { departmentId },
    });

    if (assetCount > 0) {
      throw new BadRequestException(
        `Cannot delete this department because ${assetCount} asset(s) are currently using it. Please reassign them first.`,
      );
    }

    await this.departmentRepository.remove(department);

    return { message: 'Department deleted successfully' };
  }
}
