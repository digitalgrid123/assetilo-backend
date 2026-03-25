import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { DepartmentService } from './department.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IssueStatus } from '../asset/entities/asset-issue.entity';
import { AuditActionType } from '../asset/entities/asset-audit-log.entity';
import type { RequestWithUser } from '../auth/strategies/jwt.strategy';

@Controller('organizations/:organizationId/sites/:siteId/departments')
@UseGuards(JwtAuthGuard)
export class DepartmentController {
  constructor(private readonly departmentService: DepartmentService) {}

  @Get()
  async getDepartmentsSummary(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.departmentService.getDepartmentsSummary(
      req.user.id,
      siteId,
      page,
      limit,
      search,
    );
  }

  @Get(':departmentId')
  async getDepartmentDetails(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
  ) {
    return this.departmentService.getDepartmentDetails(
      req.user.id,
      siteId,
      departmentId,
    );
  }

  @Get(':departmentId/assets')
  async getDepartmentAssets(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.departmentService.getDepartmentAssets(
      req.user.id,
      siteId,
      departmentId,
      page,
      limit,
      search,
    );
  }

  @Get(':departmentId/assets/:assetId/audit-logs')
  async getDepartmentAssetAuditLogs(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    return this.departmentService.getDepartmentAssetAuditLogs(
      req.user.id,
      siteId,
      departmentId,
      assetId,
      page,
      limit,
      search,
      actionType,
    );
  }

  @Get(':departmentId/assets/:assetId/issues')
  async getDepartmentAssetIssues(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
    @Query('status') status?: IssueStatus,
  ) {
    return this.departmentService.getDepartmentAssetIssues(
      req.user.id,
      siteId,
      departmentId,
      assetId,
      page,
      limit,
      search,
      status,
    );
  }

  @Get(':departmentId/audit-logs')
  async getDepartmentAuditLogs(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    return this.departmentService.getDepartmentAuditLogs(
      req.user.id,
      siteId,
      departmentId,
      page,
      limit,
      search,
      actionType,
    );
  }

  @Get(':departmentId/issues')
  async getDepartmentIssues(
    @Request() req: RequestWithUser,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('search') search?: string,
    @Query('status') status?: IssueStatus,
  ) {
    return this.departmentService.getDepartmentIssues(
      req.user.id,
      siteId,
      departmentId,
      page,
      limit,
      search,
      status,
    );
  }
}
