import {
  Controller,
  Post,
  Get,
  Put,
  Body,
  Param,
  UseGuards,
  Request,
  ParseIntPipe,
  Query,
  DefaultValuePipe,
  Delete,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CreateOrganizationDto } from '../dto/create-organization.dto';
import { UpdateOrganizationDto } from '../dto/update-organization.dto';
import { OrganizationService } from '../services/organization.service';
import type { RequestWithUser } from '../../auth/strategies/jwt.strategy';

@Controller('organizations')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async createOrganization(
    @Request() req: RequestWithUser,
    @Body() createOrgDto: CreateOrganizationDto,
  ) {
    return this.organizationService.createOrganization(
      req.user.id,
      createOrgDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('my-organizations')
  async getUserOrganizations(@Request() req: RequestWithUser) {
    return this.organizationService.getUserOrganizations(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('check-slug')
  async checkSlugAvailability(@Query('slug') slug: string) {
    if (!slug) {
      return { available: false, message: 'Slug parameter is required' };
    }
    return this.organizationService.validateSlugAvailability(slug);
  }

  @UseGuards(JwtAuthGuard)
  @Get('slug/:slug')
  async getOrganizationBySlug(@Param('slug') slug: string) {
    return this.organizationService.getOrganizationBySlug(slug);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  async getOrganizationDetails(
    @Param('id', ParseIntPipe) organizationId: number,
  ) {
    return this.organizationService.getOrganizationDetails(organizationId);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  async updateOrganization(
    @Request() req: RequestWithUser,
    @Param('id', ParseIntPipe) organizationId: number,
    @Body() updateOrgDto: UpdateOrganizationDto,
  ) {
    return this.organizationService.updateOrganization(
      req.user.id,
      organizationId,
      updateOrgDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':organizationId/members')
  async getOrganizationMembers(
    @Request() req: RequestWithUser,
    @Param('organizationId', ParseIntPipe) organizationId: number,

    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) rawLimit: number,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('role') role?: string,
  ) {
    const limit = Math.min(Math.max(1, rawLimit), 100);

    return this.organizationService.getOrganizationMembers(
      req.user.id,
      organizationId,
      page,
      limit,
      status,
      search,
      role,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':organizationId/members/:memberId')
  async removeOrganizationMember(
    @Request() req: RequestWithUser,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
  ) {
    return this.organizationService.removeOrganizationMember(
      req.user.id,
      organizationId,
      memberId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post(':organizationId/members/:memberId/resend-invite')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // prevent invite-spam
  async resendMemberInvitation(
    @Request() req: RequestWithUser,
    @Param('organizationId', ParseIntPipe) organizationId: number,
    @Param('memberId', ParseIntPipe) memberId: number,
  ) {
    return this.organizationService.resendMemberInvitation(
      req.user.id,
      organizationId,
      memberId,
    );
  }
}
