import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Location } from './entities/location.entity';
import { ComplianceStatus } from './entities/compliance-status.entity';
import { AssetHealth } from './entities/asset-health.entity';
import { AssetState } from './entities/asset-state.entity';
import { Criticality } from './entities/criticality.entity';
import { Category } from './entities/category.entity';
import { Department } from './entities/department.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import {
  SiteMember,
  SiteMemberRole,
} from '../organization/entities/site-member.entity';

enum AttributeType {
  LOCATION = 'LOCATION',
  COMPLIANCE_STATUS = 'COMPLIANCE_STATUS',
  ASSET_HEALTH = 'ASSET_HEALTH',
  ASSET_STATE = 'ASSET_STATE',
  CRITICALITY = 'CRITICALITY',
  CATEGORY = 'CATEGORY',
  DEPARTMENT = 'DEPARTMENT',
}

interface CreateLocationDto {
  name: string;
}

interface UpdateLocationDto {
  name?: string;
}

interface CreateComplianceStatusDto {
  name: string;
  description?: string;
}

interface UpdateComplianceStatusDto {
  name?: string;
  description?: string;
}

interface CreateAssetHealthDto {
  name: string;
  color?: string;
  description?: string;
}

interface UpdateAssetHealthDto {
  name?: string;
  color?: string;
  description?: string;
}

interface CreateAssetStateDto {
  name: string;
  description?: string;
}

interface UpdateAssetStateDto {
  name?: string;
  description?: string;
}

interface CreateCriticalityDto {
  name: string;
  level?: number;
  description?: string;
}

interface UpdateCriticalityDto {
  name?: string;
  level?: number;
  description?: string;
}

interface CreateCategoryDto {
  name: string;
  description?: string;
}

interface UpdateCategoryDto {
  name?: string;
  description?: string;
}

interface CreateDepartmentDto {
  name: string;
  description?: string;
}

interface UpdateDepartmentDto {
  name?: string;
  description?: string;
}

export interface PaginatedResponse<T> {
  message: string;
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

interface PaginationDto {
  page?: number;
  limit?: number;
}

@Injectable()
export class GlobalAttributesService {
  constructor(
    @InjectRepository(Location)
    private locationRepository: Repository<Location>,
    @InjectRepository(ComplianceStatus)
    private complianceStatusRepository: Repository<ComplianceStatus>,
    @InjectRepository(AssetHealth)
    private assetHealthRepository: Repository<AssetHealth>,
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
      where: { siteId, userId },
    });

    if (!member) {
      throw new ForbiddenException('User is not a member of this site');
    }

    return member.role;
  }

  private async canCreate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return (
      role === SiteMemberRole.SUPERADMIN || role === SiteMemberRole.SITE_ADMIN
    );
  }

  private async canUpdate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return (
      role === SiteMemberRole.SUPERADMIN || role === SiteMemberRole.SITE_ADMIN
    );
  }

  private async canDelete(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return (
      role === SiteMemberRole.SUPERADMIN || role === SiteMemberRole.SITE_ADMIN
    );
  }

  private async canRead(userId: number, siteId: number): Promise<boolean> {
    await this.checkUserRole(userId, siteId);
    return true;
  }

  private validatePagination(page: number, limit: number): void {
    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }
    if (limit < 1 || limit > 100) {
      throw new BadRequestException('Limit must be between 1 and 100');
    }
  }

  private createPaginatedResponse<T>(
    data: T[],
    total: number,
    page: number,
    limit: number,
    message: string,
  ): PaginatedResponse<T> {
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
      const found = await repository.findOne({
        where: { systemCode },
      });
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
      [AttributeType.ASSET_HEALTH]: 'AH',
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
    | AssetHealth
    | AssetState
    | Criticality
    | Category
    | Department
  > {
    const repos = {
      [AttributeType.LOCATION]: this.locationRepository,
      [AttributeType.COMPLIANCE_STATUS]: this.complianceStatusRepository,
      [AttributeType.ASSET_HEALTH]: this.assetHealthRepository,
      [AttributeType.ASSET_STATE]: this.assetStateRepository,
      [AttributeType.CRITICALITY]: this.criticalityRepository,
      [AttributeType.CATEGORY]: this.categoryRepository,
      [AttributeType.DEPARTMENT]: this.departmentRepository,
    };
    return repos[type];
  }

  // LOCATIONS
  async createLocation(
    userId: number,
    siteId: number,
    createLocationDto: CreateLocationDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const existing = await this.locationRepository.findOne({
      where: { siteId, name: createLocationDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Location with name "${createLocationDto.name}" already exists in this site`,
      );
    }

    const systemCode = await this.generateSystemCode(
      siteId,
      AttributeType.LOCATION,
    );

    const location = this.locationRepository.create({
      name: createLocationDto.name,
      systemCode,
      siteId,
      organizationId: site.organizationId,
      createdBy: userId,
    });

    await this.locationRepository.save(location);

    return {
      message: 'Location created successfully',
      location,
    };
  }

  async getLocations(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [locations, total] = await this.locationRepository.findAndCount({
      where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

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

    return {
      message: 'Location updated successfully',
      location,
    };
  }

  async deleteLocation(userId: number, siteId: number, locationId: number) {
    await this.canDelete(userId, siteId);

    const location = await this.locationRepository.findOne({
      where: { id: locationId, siteId },
    });

    if (!location) {
      throw new NotFoundException('Location not found');
    }

    await this.locationRepository.remove(location);

    return { message: 'Location deleted successfully' };
  }

  // COMPLIANCE STATUS
  async createComplianceStatus(
    userId: number,
    siteId: number,
    createDto: CreateComplianceStatusDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const existing = await this.complianceStatusRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Compliance status with name "${createDto.name}" already exists`,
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

    return {
      message: 'Compliance status created successfully',
      complianceStatus: status,
    };
  }

  async getComplianceStatuses(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [statuses, total] =
      await this.complianceStatusRepository.findAndCount({
        where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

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
    await this.canDelete(userId, siteId);

    const status = await this.complianceStatusRepository.findOne({
      where: { id: statusId, siteId },
    });

    if (!status) {
      throw new NotFoundException('Compliance status not found');
    }

    await this.complianceStatusRepository.remove(status);

    return { message: 'Compliance status deleted successfully' };
  }

  // ASSET HEALTH
  async createAssetHealth(
    userId: number,
    siteId: number,
    createDto: CreateAssetHealthDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const existing = await this.assetHealthRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Asset health with name "${createDto.name}" already exists`,
      );
    }

    const systemCode = await this.generateSystemCode(
      siteId,
      AttributeType.ASSET_HEALTH,
    );

    const health = this.assetHealthRepository.create({
      name: createDto.name,
      color: createDto.color,
      description: createDto.description,
      systemCode,
      siteId,
      organizationId: site.organizationId,
      createdBy: userId,
    });

    await this.assetHealthRepository.save(health);

    return {
      message: 'Asset health created successfully',
      assetHealth: health,
    };
  }

  async getAssetHealths(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [healths, total] = await this.assetHealthRepository.findAndCount({
      where: { siteId, isActive: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return this.createPaginatedResponse(
      healths,
      total,
      page,
      limit,
      `Found ${total} asset health(s)`,
    );
  }

  async updateAssetHealth(
    userId: number,
    siteId: number,
    healthId: number,
    updateDto: UpdateAssetHealthDto,
  ) {
    await this.canUpdate(userId, siteId);

    const health = await this.assetHealthRepository.findOne({
      where: { id: healthId, siteId },
    });

    if (!health) {
      throw new NotFoundException('Asset health not found');
    }

    if (updateDto.name && updateDto.name !== health.name) {
      const existing = await this.assetHealthRepository.findOne({
        where: { siteId, name: updateDto.name },
      });
      if (existing) {
        throw new ConflictException(
          `Asset health with name "${updateDto.name}" already exists`,
        );
      }
      health.name = updateDto.name;
    }

    if (updateDto.color !== undefined) health.color = updateDto.color || null;
    if (updateDto.description !== undefined)
      health.description = updateDto.description || null;

    health.updatedBy = userId;
    await this.assetHealthRepository.save(health);

    return {
      message: 'Asset health updated successfully',
      assetHealth: health,
    };
  }

  async deleteAssetHealth(userId: number, siteId: number, healthId: number) {
    await this.canDelete(userId, siteId);

    const health = await this.assetHealthRepository.findOne({
      where: { id: healthId, siteId },
    });

    if (!health) {
      throw new NotFoundException('Asset health not found');
    }

    await this.assetHealthRepository.remove(health);

    return { message: 'Asset health deleted successfully' };
  }

  // ASSET STATE
  async createAssetState(
    userId: number,
    siteId: number,
    createDto: CreateAssetStateDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) throw new NotFoundException('Site not found');

    const existing = await this.assetStateRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Asset state with name "${createDto.name}" already exists`,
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
    });

    await this.assetStateRepository.save(state);

    return {
      message: 'Asset state created successfully',
      assetState: state,
    };
  }

  async getAssetStates(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [states, total] = await this.assetStateRepository.findAndCount({
      where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

    const state = await this.assetStateRepository.findOne({
      where: { id: stateId, siteId },
    });

    if (!state) throw new NotFoundException('Asset state not found');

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

    return {
      message: 'Asset state updated successfully',
      assetState: state,
    };
  }

  async deleteAssetState(userId: number, siteId: number, stateId: number) {
    await this.canDelete(userId, siteId);

    const state = await this.assetStateRepository.findOne({
      where: { id: stateId, siteId },
    });

    if (!state) throw new NotFoundException('Asset state not found');

    await this.assetStateRepository.remove(state);

    return { message: 'Asset state deleted successfully' };
  }

  // CRITICALITY
  async createCriticality(
    userId: number,
    siteId: number,
    createDto: CreateCriticalityDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) throw new NotFoundException('Site not found');

    const existing = await this.criticalityRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Criticality with name "${createDto.name}" already exists`,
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

    return {
      message: 'Criticality created successfully',
      criticality,
    };
  }

  async getCriticalities(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [criticalities, total] =
      await this.criticalityRepository.findAndCount({
        where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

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

    return {
      message: 'Criticality updated successfully',
      criticality,
    };
  }

  async deleteCriticality(
    userId: number,
    siteId: number,
    criticalityId: number,
  ) {
    await this.canDelete(userId, siteId);

    const criticality = await this.criticalityRepository.findOne({
      where: { id: criticalityId, siteId },
    });

    if (!criticality) throw new NotFoundException('Criticality not found');

    await this.criticalityRepository.remove(criticality);

    return { message: 'Criticality deleted successfully' };
  }

  // CATEGORY
  async createCategory(
    userId: number,
    siteId: number,
    createDto: CreateCategoryDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) throw new NotFoundException('Site not found');

    const existing = await this.categoryRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Category with name "${createDto.name}" already exists`,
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

    return {
      message: 'Category created successfully',
      category,
    };
  }

  async getCategories(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [categories, total] = await this.categoryRepository.findAndCount({
      where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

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

    return {
      message: 'Category updated successfully',
      category,
    };
  }

  async deleteCategory(userId: number, siteId: number, categoryId: number) {
    await this.canDelete(userId, siteId);

    const category = await this.categoryRepository.findOne({
      where: { id: categoryId, siteId },
    });

    if (!category) throw new NotFoundException('Category not found');

    await this.categoryRepository.remove(category);

    return { message: 'Category deleted successfully' };
  }

  // DEPARTMENT
  async createDepartment(
    userId: number,
    siteId: number,
    createDto: CreateDepartmentDto,
  ) {
    await this.canCreate(userId, siteId);

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) throw new NotFoundException('Site not found');

    const existing = await this.departmentRepository.findOne({
      where: { siteId, name: createDto.name },
    });

    if (existing) {
      throw new ConflictException(
        `Department with name "${createDto.name}" already exists`,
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

    return {
      message: 'Department created successfully',
      department,
    };
  }

  async getDepartments(
    userId: number,
    siteId: number,
    paginationDto: PaginationDto,
  ) {
    await this.canRead(userId, siteId);

    const page = paginationDto.page || 1;
    const limit = paginationDto.limit || 10;

    this.validatePagination(page, limit);

    const [departments, total] = await this.departmentRepository.findAndCount({
      where: { siteId, isActive: true },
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
    await this.canUpdate(userId, siteId);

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

    return {
      message: 'Department updated successfully',
      department,
    };
  }

  async deleteDepartment(userId: number, siteId: number, departmentId: number) {
    await this.canDelete(userId, siteId);

    const department = await this.departmentRepository.findOne({
      where: { id: departmentId, siteId },
    });

    if (!department) throw new NotFoundException('Department not found');

    await this.departmentRepository.remove(department);

    return { message: 'Department deleted successfully' };
  }
}
