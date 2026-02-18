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
} from '@nestjs/common';

import { Request as ExpressRequest } from 'express';
import {
  GlobalAttributesService,
  PaginatedResponse,
  AllAttributesResponse,
} from './global-attributes.service';
import {
  CreateAssetStateDto,
  CreateCategoryDto,
  CreateComplianceStatusDto,
  CreateCriticalityDto,
  CreateDepartmentDto,
  CreateHealthStatusDto,
  CreateLocationDto,
  UpdateAssetStateDto,
  UpdateCategoryDto,
  UpdateComplianceStatusDto,
  UpdateCriticalityDto,
  UpdateDepartmentDto,
  UpdateHealthStatusDto,
  UpdateLocationDto,
} from './dto/global-attributes.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('organizations/:organizationId/attributes')
export class GlobalAttributesController {
  constructor(
    private readonly globalAttributesService: GlobalAttributesService,
  ) {}

  // ========== GET ALL ATTRIBUTES (CONSOLIDATED ENDPOINT) ==========
  @UseGuards(JwtAuthGuard)
  @Get('all/site/:siteId')
  async getAllAttributes(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('search') search?: string,
  ): Promise<AllAttributesResponse> {
    return this.globalAttributesService.getAllAttributes(req.user.id, siteId, {
      search,
    });
  }

  // ========== LOCATIONS ==========
  @UseGuards(JwtAuthGuard)
  @Post('locations')
  async createLocation(
    @Request() req: JwtRequest,
    @Body() createLocationDto: CreateLocationDto,
  ) {
    return this.globalAttributesService.createLocation(
      req.user.id,
      createLocationDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('locations/site/:siteId')
  async getLocations(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getLocations(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('locations/:locationId/site/:siteId')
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
  @Delete('locations/:locationId/site/:siteId')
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
    @Body() createDto: CreateComplianceStatusDto,
  ) {
    return this.globalAttributesService.createComplianceStatus(
      req.user.id,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('compliance-statuses/site/:siteId')
  async getComplianceStatuses(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getComplianceStatuses(
      req.user.id,
      siteId,
      { page, limit, search },
    );
  }

  @UseGuards(JwtAuthGuard)
  @Put('compliance-statuses/:statusId/site/:siteId')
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
  @Delete('compliance-statuses/:statusId/site/:siteId')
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

  // ========== HEALTH STATUS ==========
  @UseGuards(JwtAuthGuard)
  @Post('health-statuses')
  async createHealthStatus(
    @Request() req: JwtRequest,
    @Body() createDto: CreateHealthStatusDto,
  ) {
    return this.globalAttributesService.createHealthStatus(
      req.user.id,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('health-statuses/site/:siteId')
  async getHealthStatuses(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getHealthStatuses(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('health-statuses/:statusId/site/:siteId')
  async updateHealthStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('statusId', ParseIntPipe) statusId: number,
    @Body() updateDto: UpdateHealthStatusDto,
  ) {
    return this.globalAttributesService.updateHealthStatus(
      req.user.id,
      siteId,
      statusId,
      updateDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('health-statuses/:statusId/site/:siteId')
  async deleteHealthStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('statusId', ParseIntPipe) statusId: number,
  ) {
    return this.globalAttributesService.deleteHealthStatus(
      req.user.id,
      siteId,
      statusId,
    );
  }

  // ========== ASSET STATE ==========
  @UseGuards(JwtAuthGuard)
  @Post('asset-states')
  async createAssetState(
    @Request() req: JwtRequest,
    @Body() createDto: CreateAssetStateDto,
  ) {
    return this.globalAttributesService.createAssetState(
      req.user.id,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('asset-states/site/:siteId')
  async getAssetStates(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getAssetStates(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('asset-states/:stateId/site/:siteId')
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
  @Delete('asset-states/:stateId/site/:siteId')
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
    @Body() createDto: CreateCriticalityDto,
  ) {
    return this.globalAttributesService.createCriticality(
      req.user.id,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('criticalities/site/:siteId')
  async getCriticalities(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getCriticalities(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('criticalities/:criticalityId/site/:siteId')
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
  @Delete('criticalities/:criticalityId/site/:siteId')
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
    @Body() createDto: CreateCategoryDto,
  ) {
    return this.globalAttributesService.createCategory(req.user.id, createDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('categories/site/:siteId')
  async getCategories(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getCategories(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('categories/:categoryId/site/:siteId')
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
  @Delete('categories/:categoryId/site/:siteId')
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
    @Body() createDto: CreateDepartmentDto,
  ) {
    return this.globalAttributesService.createDepartment(
      req.user.id,
      createDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('departments/site/:siteId')
  async getDepartments(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new ParseIntPipe({ optional: true }))
    page?: number,
    @Query('limit', new ParseIntPipe({ optional: true }))
    limit?: number,
    @Query('search') search?: string,
  ): Promise<PaginatedResponse<any>> {
    return this.globalAttributesService.getDepartments(req.user.id, siteId, {
      page,
      limit,
      search,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Put('departments/:departmentId/site/:siteId')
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
  @Delete('departments/:departmentId/site/:siteId')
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

  @UseGuards(JwtAuthGuard)
  @Put('asset-states/:stateId/site/:siteId/visibility')
  async toggleAssetStateVisibility(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('stateId', ParseIntPipe) stateId: number,
    @Body('isHidden') isHidden: boolean,
  ) {
    return this.globalAttributesService.toggleAssetStateVisibility(
      req.user.id,
      siteId,
      stateId,
      isHidden,
    );
  }
}
