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
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

import { CreateOrganizationDto } from '../dto/create-organization.dto';
import { UpdateOrganizationDto } from '../dto/update-organization.dto';
import { Request as ExpressRequest } from 'express';
import { OrganizationService } from '../services/organization.service';

interface JwtRequest extends ExpressRequest {
  user: { id: number };
}

@Controller('organizations')
export class OrganizationController {
  constructor(private readonly organizationService: OrganizationService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  async createOrganization(
    @Request() req: JwtRequest,
    @Body() createOrgDto: CreateOrganizationDto,
  ) {
    return this.organizationService.createOrganization(
      req.user.id,
      createOrgDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('my-organizations')
  async getUserOrganizations(@Request() req: JwtRequest) {
    return this.organizationService.getUserOrganizations(req.user.id);
  }

  // NEW ENDPOINT: Check if slug is available (real-time validation)
  @Get('check-slug')
  async checkSlugAvailability(@Query('slug') slug: string) {
    if (!slug) {
      return {
        available: false,
        message: 'Slug parameter is required',
      };
    }
    return this.organizationService.validateSlugAvailability(slug);
  }

  @Get('slug/:slug')
  async getOrganizationBySlug(@Param('slug') slug: string) {
    return this.organizationService.getOrganizationBySlug(slug);
  }

  @Get(':id')
  async getOrganizationDetails(
    @Param('id', ParseIntPipe) organizationId: number,
  ) {
    return this.organizationService.getOrganizationDetails(organizationId);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  async updateOrganization(
    @Request() req: JwtRequest,
    @Param('id', ParseIntPipe) organizationId: number,
    @Body() updateOrgDto: UpdateOrganizationDto,
  ) {
    return this.organizationService.updateOrganization(
      req.user.id,
      organizationId,
      updateOrgDto,
    );
  }
}
