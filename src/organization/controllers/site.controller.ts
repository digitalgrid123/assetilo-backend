// In site.controller.ts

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
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { SiteService } from '../services/site.service';
import { CreateSiteDto } from '../dto/create-site.dto';
import { UpdateSiteDto } from '../dto/update-site.dto';
import { InviteUsersDto } from '../dto/invite-users.dto';
import { UpdateMemberRoleDto } from '../dto/update-member-role.dto';
import { UpdateMemberStatusDto } from '../dto/update-member-status.dto';
import { Request as ExpressRequest } from 'express';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller()
export class SiteController {
  constructor(private readonly siteService: SiteService) {}

  @UseGuards(JwtAuthGuard)
  @Post('organizations/:organizationId/sites')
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
  @Get('organizations/:organizationId/sites')
  async getSites(
    @Request() req: JwtRequest,
    @Param('organizationId', ParseIntPipe) organizationId: number,
  ) {
    return this.siteService.getSitesByOrganization(req.user.id, organizationId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('organizations/:organizationId/sites/:siteId')
  async getSiteDetails(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.siteService.getSiteDetails(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Put('organizations/:organizationId/sites/:siteId')
  async updateSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Body() updateSiteDto: UpdateSiteDto,
  ) {
    return this.siteService.updateSite(req.user.id, siteId, updateSiteDto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('organizations/:organizationId/sites/:siteId')
  async deleteSite(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.siteService.deleteSite(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('organizations/:organizationId/sites/:siteId/invite')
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
  @Get('organizations/:organizationId/sites/:siteId/members')
  async getSiteMembers(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
  ) {
    return this.siteService.getSiteMembers(req.user.id, siteId);
  }

  @UseGuards(JwtAuthGuard)
  @Put('organizations/:organizationId/sites/:siteId/members/:memberId/role')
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
  @Put('organizations/:organizationId/sites/:siteId/members/:memberId/status')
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

  @UseGuards(JwtAuthGuard)
  @Delete('organizations/:organizationId/sites/:siteId/members/:memberId')
  async removeMember(
    @Request() req: JwtRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
  ) {
    return this.siteService.removeMember(req.user.id, siteId, memberId);
  }

  @Get('invite/:token')
  async getInvitationByToken(@Param('token') token: string) {
    return this.siteService.getInvitationByToken(token);
  }

  @UseGuards(JwtAuthGuard)
  @Get('invite/:token/verify')
  async verifyInvitationForUser(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.verifyInvitationForUser(token, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('invite/:token/accept')
  async acceptInvitationByToken(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.acceptInvitationByToken(token, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('invite/:token/reject')
  async rejectInvitationByToken(
    @Request() req: JwtRequest,
    @Param('token') token: string,
  ) {
    return this.siteService.rejectInvitationByToken(token, req.user.id);
  }
}
