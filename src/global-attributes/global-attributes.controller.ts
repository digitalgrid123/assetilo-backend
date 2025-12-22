import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  ParseIntPipe,
  Query,
  DefaultValuePipe,
} from '@nestjs/common';

import { Request as ExpressRequest } from 'express';
import {
  GlobalAttributesService,
  PaginatedResponse,
} from './global-attributes.service';
import {
  CreateAssetHealthDto,
  CreateAssetStateDto,
  CreateCategoryDto,
  CreateComplianceStatusDto,
  CreateCriticalityDto,
  CreateDepartmentDto,
  CreateLocationDto,
  UpdateAssetHealthDto,
  UpdateAssetStateDto,
  UpdateCategoryDto,
  UpdateComplianceStatusDto,
  UpdateCriticalityDto,
  UpdateDepartmentDto,
  UpdateLocationDto,
} from './dto/global-attributes.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('organizations/:organizationId/sites/:siteId/attributes')
export class GlobalAttributesController {
  constructor(
    private readonly globalAttributesService: GlobalAttributesService,
  ) {}

  // ========== LOCATIONS ==========
  @UseGuards(JwtAuthGuard)
  @Post('locations')
  async createLocation(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createLocationDto: CreateLocationDto,
  ) {
    return this.globalAttributesService.createLocation(
      req.user.id,
      siteId,
      createLocationDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('locations')
  async getLocations(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getLocations(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('locations/:locationId')
  async updateLocation(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('locationId', ParseIntPipe) locationId: number,
    @Body() updateLocationDto: UpdateLocationDto,
  ) {
    return this.globalAttributesService.updateLocation(
      req.user.id,
      siteId,
      locationId,
      updateLocationDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('locations/:locationId')
  async deleteLocation(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('locationId', ParseIntPipe) locationId: number,
  ) {
    return this.globalAttributesService.deleteLocation(
      req.user.id,
      siteId,
      locationId,
    );
  }

  // ========== COMPLIANCE STATUS ==========
  @UseGuards(JwtAuthGuard)
  @Post('compliance-statuses')
  async createComplianceStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateComplianceStatusDto,
  ) {
    return this.globalAttributesService.createComplianceStatus(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('compliance-statuses')
  async getComplianceStatuses(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getComplianceStatuses(
      req.user.id,
      siteId,
      { page, limit },
    );
  }

  @UseGuards(JwtAuthGuard)
  @Put('compliance-statuses/:statusId')
  async updateComplianceStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('statusId', ParseIntPipe) statusId: number,
    @Body() updateDto: UpdateComplianceStatusDto,
  ) {
    return this.globalAttributesService.updateComplianceStatus(
      req.user.id,
      siteId,
      statusId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('compliance-statuses/:statusId')
  async deleteComplianceStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('statusId', ParseIntPipe) statusId: number,
  ) {
    return this.globalAttributesService.deleteComplianceStatus(
      req.user.id,
      siteId,
      statusId,
    );
  }

  // ========== ASSET HEALTH ==========
  @UseGuards(JwtAuthGuard)
  @Post('asset-healths')
  async createAssetHealth(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateAssetHealthDto,
  ) {
    return this.globalAttributesService.createAssetHealth(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('asset-healths')
  async getAssetHealths(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getAssetHealths(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('asset-healths/:healthId')
  async updateAssetHealth(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('healthId', ParseIntPipe) healthId: number,
    @Body() updateDto: UpdateAssetHealthDto,
  ) {
    return this.globalAttributesService.updateAssetHealth(
      req.user.id,
      siteId,
      healthId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('asset-healths/:healthId')
  async deleteAssetHealth(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('healthId', ParseIntPipe) healthId: number,
  ) {
    return this.globalAttributesService.deleteAssetHealth(
      req.user.id,
      siteId,
      healthId,
    );
  }

  // ========== ASSET STATE ==========
  @UseGuards(JwtAuthGuard)
  @Post('asset-states')
  async createAssetState(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateAssetStateDto,
  ) {
    return this.globalAttributesService.createAssetState(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('asset-states')
  async getAssetStates(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getAssetStates(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('asset-states/:stateId')
  async updateAssetState(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('stateId', ParseIntPipe) stateId: number,
    @Body() updateDto: UpdateAssetStateDto,
  ) {
    return this.globalAttributesService.updateAssetState(
      req.user.id,
      siteId,
      stateId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('asset-states/:stateId')
  async deleteAssetState(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('stateId', ParseIntPipe) stateId: number,
  ) {
    return this.globalAttributesService.deleteAssetState(
      req.user.id,
      siteId,
      stateId,
    );
  }

  // ========== CRITICALITY ==========
  @UseGuards(JwtAuthGuard)
  @Post('criticalities')
  async createCriticality(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateCriticalityDto,
  ) {
    return this.globalAttributesService.createCriticality(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('criticalities')
  async getCriticalities(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getCriticalities(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('criticalities/:criticalityId')
  async updateCriticality(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('criticalityId', ParseIntPipe) criticalityId: number,
    @Body() updateDto: UpdateCriticalityDto,
  ) {
    return this.globalAttributesService.updateCriticality(
      req.user.id,
      siteId,
      criticalityId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('criticalities/:criticalityId')
  async deleteCriticality(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('criticalityId', ParseIntPipe) criticalityId: number,
  ) {
    return this.globalAttributesService.deleteCriticality(
      req.user.id,
      siteId,
      criticalityId,
    );
  }

  // ========== CATEGORY ==========
  @UseGuards(JwtAuthGuard)
  @Post('categories')
  async createCategory(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateCategoryDto,
  ) {
    return this.globalAttributesService.createCategory(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('categories')
  async getCategories(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getCategories(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('categories/:categoryId')
  async updateCategory(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('categoryId', ParseIntPipe) categoryId: number,
    @Body() updateDto: UpdateCategoryDto,
  ) {
    return this.globalAttributesService.updateCategory(
      req.user.id,
      siteId,
      categoryId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('categories/:categoryId')
  async deleteCategory(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('categoryId', ParseIntPipe) categoryId: number,
  ) {
    return this.globalAttributesService.deleteCategory(
      req.user.id,
      siteId,
      categoryId,
    );
  }

  // ========== DEPARTMENT ==========
  @UseGuards(JwtAuthGuard)
  @Post('departments')
  async createDepartment(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createDto: CreateDepartmentDto,
  ) {
    return this.globalAttributesService.createDepartment(
      req.user.id,
      siteId,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('departments')
  async getDepartments(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getDepartments(req.user.id, siteId, {
      page,
      limit,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('departments/:departmentId')
  async updateDepartment(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Body() updateDto: UpdateDepartmentDto,
  ) {
    return this.globalAttributesService.updateDepartment(
      req.user.id,
      siteId,
      departmentId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('departments/:departmentId')
  async deleteDepartment(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
  ) {
    return this.globalAttributesService.deleteDepartment(
      req.user.id,
      siteId,
      departmentId,
    );
  }
}
