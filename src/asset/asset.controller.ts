import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';
import { AssetService } from './asset.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreateAssetDocumentDto,
  UpdateComplianceStatusDto,
  UpdateCriticalityDto,
  UpdateAssetStateDto,
  UpdateAssignedToDto,
  UpdateMaintainedByDto,
  UpdateHealthStatusDto,
} from './dto/asset-document.dto';
import { AuditActionType } from './entities/asset-audit-log.entity';
import { AssetFilterDto } from './dto/asset-filter.dto';
import { CreateAssetDto } from './dto/create-asset.dto';
import { UpdateAssetDto } from './dto/update-asset.dto';
import {
  MaintenanceScheduleDto,
  UpdateFailureProbabilityDto,
  UpdateMaintenanceDto,
} from './dto/maintenance.dto';
import { CreateAssetUpdateDto } from './dto/asset-update.dto';
import {
  AssetIssueFilterDto,
  CreateAssetIssueDto,
  UpdateAssetIssueDto,
} from './dto/asset-issue.dto';

interface AuthRequest {
  user: {
    sub?: number;
    id?: number;
  };
}

@Controller('organizations/:organizationId/sites/:siteId/assets')
@UseGuards(JwtAuthGuard)
export class AssetController {
  constructor(private readonly assetService: AssetService) {}

  // Helper method to extract user ID from JWT
  private getUserId(req: AuthRequest): number {
    const userId = req.user?.sub || req.user?.id;

    if (!userId || typeof userId !== 'number') {
      throw new BadRequestException('User ID not found in JWT token');
    }

    return userId;
  }

  // Asset Issues Endpoints
  @Post('issues')
  async createAssetIssue(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createIssueDto: CreateAssetIssueDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.createAssetIssue(userId, siteId, createIssueDto);
  }

  @Get('issues')
  async getAssetIssues(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query() filterDto: AssetIssueFilterDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetIssues(userId, siteId, filterDto);
  }

  @Get('issues/:issueId')
  async getAssetIssueDetails(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('issueId', ParseIntPipe) issueId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetIssueDetails(userId, siteId, issueId);
  }

  @Put('issues/:issueId')
  async updateAssetIssue(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('issueId', ParseIntPipe) issueId: number,
    @Body() updateIssueDto: UpdateAssetIssueDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateAssetIssue(
      userId,
      siteId,
      issueId,
      updateIssueDto,
    );
  }

  @Delete('issues/:issueId')
  async deleteAssetIssue(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('issueId', ParseIntPipe) issueId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.deleteAssetIssue(userId, siteId, issueId);
  }

  @Post()
  async createAsset(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() createAssetDto: CreateAssetDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.createAsset(userId, siteId, createAssetDto);
  }

  @Get()
  async getAssets(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query() filterDto: AssetFilterDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssets(userId, siteId, filterDto);
  }

  @Get(':assetId')
  async getAssetDetails(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetDetails(userId, siteId, assetId);
  }

  @Put(':assetId')
  async updateAsset(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() updateAssetDto: UpdateAssetDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateAsset(
      userId,
      siteId,
      assetId,
      updateAssetDto,
    );
  }

  @Delete(':assetId')
  async deleteAsset(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.deleteAsset(userId, siteId, assetId);
  }

  @Put(':assetId/maintenance')
  async updateMaintenance(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() updateMaintenanceDto: UpdateMaintenanceDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateMaintenance(
      userId,
      siteId,
      assetId,
      updateMaintenanceDto,
    );
  }

  @Put(':assetId/maintenance-schedule')
  async updateMaintenanceSchedule(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() scheduleDto: MaintenanceScheduleDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateMaintenanceSchedule(
      userId,
      siteId,
      assetId,
      scheduleDto,
    );
  }

  @Put(':assetId/failure-probability')
  async updateFailureProbability(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() failureDto: UpdateFailureProbabilityDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateFailureProbability(
      userId,
      siteId,
      assetId,
      failureDto,
    );
  }

  @Put(':assetId/health')
  updateAssetHealth(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateHealthStatusDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateHealthStatus(userId, siteId, assetId, dto);
  }

  @Put(':assetId/compliance-status')
  async updateComplianceStatus(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateComplianceStatusDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateComplianceStatus(
      userId,
      siteId,
      assetId,
      dto,
    );
  }

  @Put(':assetId/criticality')
  async updateCriticality(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateCriticalityDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateCriticality(userId, siteId, assetId, dto);
  }

  @Put(':assetId/asset-state')
  async updateAssetState(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateAssetStateDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateAssetState(userId, siteId, assetId, dto);
  }

  @Put(':assetId/assigned-to')
  async updateAssignedTo(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateAssignedToDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateAssignedTo(userId, siteId, assetId, dto);
  }

  @Put(':assetId/maintained-by')
  async updateMaintainedBy(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() dto: UpdateMaintainedByDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.updateMaintainedBy(userId, siteId, assetId, dto);
  }

  @Post(':assetId/updates')
  async createAssetUpdate(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() createUpdateDto: CreateAssetUpdateDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.createAssetUpdate(
      userId,
      siteId,
      assetId,
      createUpdateDto,
    );
  }

  @Get(':assetId/updates')
  async getAssetUpdates(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetUpdates(
      userId,
      siteId,
      assetId,
      page || 1,
      limit || 10,
    );
  }

  @Delete(':assetId/updates/:updateId')
  async deleteAssetUpdate(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Param('updateId', ParseIntPipe) updateId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.deleteAssetUpdate(
      userId,
      siteId,
      assetId,
      updateId,
    );
  }

  @Post(':assetId/documents')
  async createAssetDocument(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Body() createDocumentDto: CreateAssetDocumentDto,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.createAssetDocument(
      userId,
      siteId,
      assetId,
      createDocumentDto,
    );
  }

  @Get(':assetId/documents')
  async getAssetDocuments(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetDocuments(
      userId,
      siteId,
      assetId,
      page || 1,
      limit || 10,
      search,
    );
  }

  @Delete(':assetId/documents/:documentId')
  async deleteAssetDocument(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Param('documentId', ParseIntPipe) documentId: number,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.deleteAssetDocument(
      userId,
      siteId,
      assetId,
      documentId,
    );
  }

  @Get(':assetId/audit-logs')
  async getAssetAuditLogs(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAssetAuditLogs(
      userId,
      siteId,
      assetId,
      page || 1,
      limit || 10,
      search,
      actionType,
    );
  }

  @Get('audit-logs/all')
  async getAllAuditLogs(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAllAuditLogs(
      userId,
      siteId,
      page || 1,
      limit || 10,
      search,
      actionType,
    );
  }

  @Get('updates/all')
  async getAllAssetUpdates(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    const userId = this.getUserId(req);
    return this.assetService.getAllAssetUpdates(
      userId,
      siteId,
      page || 1,
      limit || 10,
      search,
    );
  }
}
