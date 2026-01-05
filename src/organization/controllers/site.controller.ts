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
  Req,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SiteService, UserRoleData } from '../services/site.service';
import { CreateSiteDto } from '../dto/create-site.dto';
import { UpdateSiteDto } from '../dto/update-site.dto';
import { InviteUsersDto } from '../dto/invite-users.dto';
import { UpdateMemberRoleDto } from '../dto/update-member-role.dto';
import { UpdateMemberStatusDto } from '../dto/update-member-status.dto';
import { Request as ExpressRequest } from 'express';
import { PaginationQueryDto } from '../dto/pagination.dto';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('organizations')
export class SiteController {
  constructor(private readonly siteService: SiteService) {}

  @UseGuards(JwtAuthGuard)
  @Post(':organizationId/sites')
  async createSite(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Body() createSiteDto: CreateSiteDto,
  ) {
    return this.siteService.createSite(
      req.user.id,
      organizationId,
      createSiteDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':organizationId/sites')
  async getSites(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Query() paginationQuery: PaginationQueryDto,
  ) {
    return this.siteService.getSitesByOrganization(
      req.user.id,
      organizationId,
      paginationQuery.page,
      paginationQuery.limit,
      paginationQuery.search,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':organizationId/sites/:siteId')
  async getSiteDetails(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.siteService.getSiteDetails(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':organizationId/sites/:siteId')
  async updateSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() updateSiteDto: UpdateSiteDto,
  ) {
    return this.siteService.updateSite(req.user.id, siteId, updateSiteDto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':organizationId/sites/:siteId')
  async deleteSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.siteService.deleteSite(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':organizationId/sites/:siteId/invite')
  async inviteUsers(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() inviteUsersDto: InviteUsersDto,
  ) {
    return this.siteService.inviteUsersToSite(
      req.user.id,
      siteId,
      inviteUsersDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':organizationId/sites/:siteId/members')
  async getSiteMembers(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
  ) {
    return this.siteService.getSiteMembers(
      req.user.id,
      siteId,
      page,
      limit,
      status,
      search,
      role,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':organizationId/sites/:siteId/members/:memberId')
  async removeSiteMember(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
  ) {
    return this.siteService.removeSiteMember(req.user.id, siteId, memberId);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':organizationId/sites/:siteId/members/:memberId/resend-invite')
  async resendMemberInvitation(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
  ) {
    return this.siteService.resendMemberInvitation(
      req.user.id,
      siteId,
      memberId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Put(':organizationId/sites/:siteId/members/:memberId/role')
  async updateMemberRole(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @Body() updateRoleDto: UpdateMemberRoleDto,
  ) {
    return this.siteService.updateMemberRole(
      req.user.id,
      siteId,
      memberId,
      updateRoleDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Put(':organizationId/sites/:siteId/members/:memberId/status')
  async updateMemberStatus(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
    @Body() updateStatusDto: UpdateMemberStatusDto,
  ) {
    return this.siteService.updateMemberStatus(
      req.user.id,
      siteId,
      memberId,
      updateStatusDto,
    );
  }
}

/**
 * ✅ INVITATION CONTROLLER
 * Handles invitation endpoints with organization tracking
 * - Get invitation details (public)
 * - Verify invitation for user (protected)
 * - Accept invitation (protected) - ✅ Adds user to organization
 * - Reject invitation (protected)
 */
@Controller('invite')
export class InvitationController {
  constructor(private readonly siteService: SiteService) {}

  /**
   * Get invitation details by token
   * Public endpoint - no auth required
   * Returns: Invitation info with site, organization, and inviter details
   */
  @Get(':token')
  async getInvitationByToken(@Param('token') token: string) {
    return this.siteService.getInvitationByToken(token);
  }

  /**
   * Verify invitation for logged-in user
   * Checks if user email matches invitation email
   * Protected endpoint - requires JWT
   */
  @UseGuards(JwtAuthGuard)
  @Get(':token/verify')
  async verifyInvitationForUser(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.verifyInvitationForUser(token, req.user.id);
  }

  /**
   * Accept invitation by token
   * ✅ AUTOMATICALLY:
   * - Adds user to organization
   * - Sets SiteMember status to ACTIVE
   * - Clears invitation token
   * Protected endpoint - requires JWT
   */
  @UseGuards(JwtAuthGuard)
  @Post(':token/accept')
  async acceptInvitationByToken(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.acceptInvitationByToken(token, req.user.id);
  }

  /**
   * Reject invitation by token
   * Sets invitation status to REJECTED
   * Sends notification to inviter
   * Protected endpoint - requires JWT
   */
  @UseGuards(JwtAuthGuard)
  @Post(':token/reject')
  async rejectInvitationByToken(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.rejectInvitationByToken(token, req.user.id);
  }

  @Get(':siteId/my-role')
  async getMyRole(
    @Param('siteId') siteId: number,
    @Req() request: JwtRequest,
  ): Promise<{
    message: string;
    role: UserRoleData | null;
  }> {
    const userId = request.user.id;
    const role = await this.siteService.getCurrentUserRoleInSite(
      userId,
      siteId,
    );
    return {
      message: 'User role retrieved successfully',
      role,
    };
  }
}
