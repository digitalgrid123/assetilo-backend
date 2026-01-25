import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';
import { DepartmentService } from './department.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { IssueStatus } from '../asset/entities/asset-issue.entity';
import { AuditActionType } from '../asset/entities/asset-audit-log.entity';

interface AuthRequest {
  user: {
    sub?: number;
    id?: number;
  };
}

@Controller('organizations/:organizationId/sites/:siteId/departments')
@UseGuards(JwtAuthGuard)
export class DepartmentController {
  constructor(private readonly departmentService: DepartmentService) {}

  private getUserId(req: AuthRequest): number {
    const userId = req.user?.sub || req.user?.id;
    if (!userId || typeof userId !== 'number') {
      throw new BadRequestException('User ID not found in JWT token');
    }
    return userId;
  }

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments
   *
   * Get all departments with summary analytics including:
   * - Name
   * - Health Status (max health status of all assets in department)
   * - Total Assets Count
   * - Total Value (sum of currentValue of all assets)
   * - Compliance Status (max compliance status of all assets)
   * - Open Issues Count (unresolved issues for assets in department)
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by name or systemCode)
   */
  @Get()
  async getDepartmentsSummary(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentsSummary(
      userId,
      siteId,
      page || 1,
      limit || 10,
      search,
    );
  }

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId
   *
   * Get detailed analytics for a specific department including:
   * - Department details
   * - Total assets and total value
   * - Health status breakdown (count by each status)
   * - Compliance status breakdown (count by each status)
   * - Asset state breakdown
   * - Open and resolved issues count
   */
  @Get(':departmentId')
  async getDepartmentDetails(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentDetails(
      userId,
      siteId,
      departmentId,
    );
  }

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId/assets
   *
   * Get all assets in a specific department with pagination
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by asset name or tag)
   *
   * Returns:
   * - All assets with their relations (category, health status, compliance status, etc.)
   * - Same format as getAssets endpoint
   * - Pagination info
   */
  @Get(':departmentId/assets')
  async getDepartmentAssets(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentAssets(
      userId,
      siteId,
      departmentId,
      page || 1,
      limit || 10,
      search,
    );
  }
  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId/assets/:assetId/audit-logs
   *
   * Get all audit logs for a specific asset in a department
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by description, action type, user name/email)
   * - actionType: AuditActionType (optional - filter by specific action type)
   *
   * Returns:
   * - Department info
   * - Asset info
   * - All audit logs for the asset
   * - Pagination info
   */
  @Get(':departmentId/assets/:assetId/audit-logs')
  async getDepartmentAssetAuditLogs(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentAssetAuditLogs(
      userId,
      siteId,
      departmentId,
      assetId,
      page || 1,
      limit || 10,
      search,
      actionType,
    );
  }

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId/assets/:assetId/issues
   *
   * Get all issues for a specific asset in a department
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by issue name or description)
   * - status: IssueStatus (optional - filter by status: REPORTED, IN_PROGRESS, RESOLVED)
   *
   * Returns:
   * - Department info
   * - Asset info
   * - All issues for the asset
   * - Pagination info
   */
  @Get(':departmentId/assets/:assetId/issues')
  async getDepartmentAssetIssues(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Param('assetId', ParseIntPipe) assetId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('status') status?: IssueStatus,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentAssetIssues(
      userId,
      siteId,
      departmentId,
      assetId,
      page || 1,
      limit || 10,
      search,
      status,
    );
  }
  // Add these methods to DepartmentController

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId/audit-logs
   *
   * Get all audit logs for all assets in a specific department
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by description, action type, user name/email, or asset name)
   * - actionType: AuditActionType (optional - filter by specific action type)
   *
   * Returns:
   * - Department info
   * - All audit logs for all assets in the department
   * - Pagination info
   */
  @Get(':departmentId/audit-logs')
  async getDepartmentAuditLogs(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('actionType') actionType?: AuditActionType,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentAuditLogs(
      userId,
      siteId,
      departmentId,
      page || 1,
      limit || 10,
      search,
      actionType,
    );
  }

  /**
   * GET /organizations/:organizationId/sites/:siteId/departments/:departmentId/issues
   *
   * Get all issues for all assets in a specific department
   *
   * Query Parameters:
   * - page: number (default: 1)
   * - limit: number (default: 10, max: 100)
   * - search: string (optional - search by issue name, description, or asset name)
   * - status: IssueStatus (optional - filter by status: REPORTED, IN_PROGRESS, RESOLVED)
   *
   * Returns:
   * - Department info
   * - All issues for all assets in the department
   * - Pagination info
   */
  @Get(':departmentId/issues')
  async getDepartmentIssues(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('departmentId', ParseIntPipe) departmentId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('status') status?: IssueStatus,
  ) {
    const userId = this.getUserId(req);
    return this.departmentService.getDepartmentIssues(
      userId,
      siteId,
      departmentId,
      page || 1,
      limit || 10,
      search,
      status,
    );
  }
}
