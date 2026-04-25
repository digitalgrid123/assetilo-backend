import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organization } from '../entities/organization.entity';
import { User } from '../../auth/entities/user.entity';
import {
  InvitationStatus,
  SiteMember,
  SiteMemberRole,
} from '../entities/site-member.entity';
import { CreateOrganizationDto } from '../dto/create-organization.dto';
import { UpdateOrganizationDto } from '../dto/update-organization.dto';
import { Site } from '../entities/site.entity';
import { EmailService } from '../../email/email.service';
import { randomBytes } from 'crypto';
import { AgentConfiguration } from '../../insight/entities/agent-configuration.entity';
import { AgentType } from '../../insight/entities/agent-alert.entity';

export interface MemberMap {
  id: number;
  email: string;
  name: string;
  status: string;
  role: string;
  dateJoined: Date | undefined;
  createdAt: Date | undefined;
}

const DEFAULT_CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: '₦',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  CAD: '$',
  AUD: '$',
};

const DEFAULT_CONFIG = {
  currency: 'USD',
  currencySymbol: '$',
  timezone: 'GMT',
  dateFormat: 'MM/dd/yyyy',
  financialYearStart: 'January',
};

@Injectable()
export class OrganizationService {
  constructor(
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Site) // Add this
    private siteRepository: Repository<Site>,
    @InjectRepository(AgentConfiguration)
    private agentConfigRepository: Repository<AgentConfiguration>,
    private emailService: EmailService, // Add this
  ) {}
  private validateMemberStatus(status?: string): void {
    if (status) {
      const validStatuses = ['ACTIVE', 'INACTIVE', 'PENDING', 'REJECTED'];
      if (!validStatuses.includes(status.toUpperCase())) {
        throw new BadRequestException(
          `Invalid status. Valid values are: ${validStatuses.join(', ')}`,
        );
      }
    }
  }

  private validateMemberRole(role?: string): void {
    if (role) {
      const validRoles = [
        'superadmin',
        'site_admin',
        'asset_operator',
        'general_user',
      ];
      if (!validRoles.includes(role.toLowerCase())) {
        throw new BadRequestException(
          `Invalid role. Valid values are: ${validRoles.join(', ')}`,
        );
      }
    }
  }

  private validateSlug(slug: string): void {
    const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    if (!slugRegex.test(slug)) {
      throw new BadRequestException(
        'Slug must be lowercase, alphanumeric with hyphens only',
      );
    }

    if (slug.length < 3) {
      throw new BadRequestException('Slug must be at least 3 characters long');
    }

    if (slug.length > 50) {
      throw new BadRequestException('Slug must not exceed 50 characters');
    }

    if (slug.startsWith('-') || slug.endsWith('-')) {
      throw new BadRequestException('Slug cannot start or end with a hyphen');
    }

    const reservedSlugs = [
      'admin',
      'api',
      'auth',
      'login',
      'signup',
      'register',
      'dashboard',
      'settings',
      'profile',
      'organizations',
      'sites',
      'users',
      'members',
      'invitations',
      'upload',
      'www',
      'app',
      'help',
      'support',
      'about',
      'contact',
      'terms',
      'privacy',
      'blog',
      'docs',
      'documentation',
    ];

    if (reservedSlugs.includes(slug)) {
      throw new BadRequestException(
        `Slug "${slug}" is reserved and cannot be used`,
      );
    }
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  }

  private getCurrencySymbol(currency: string): string {
    return DEFAULT_CURRENCY_SYMBOLS[currency] || '$';
  }

  async checkSlugAvailability(slug: string): Promise<boolean> {
    const normalizedSlug = slug.toLowerCase().trim();

    try {
      this.validateSlug(normalizedSlug);
    } catch {
      return false;
    }

    const existingOrg = await this.organizationRepository.findOne({
      where: { slug: normalizedSlug },
    });

    return !existingOrg;
  }

  private async generateUniqueSlug(baseSlug: string): Promise<string> {
    let slug = baseSlug;
    let counter = 1;
    const MAX_ATTEMPTS = 1000;

    let exists = await this.organizationRepository.findOne({
      where: { slug },
    });

    for (let attempt = 0; attempt < MAX_ATTEMPTS && exists; attempt++) {
      slug = `${baseSlug}-${counter}`;
      exists = await this.organizationRepository.findOne({
        where: { slug },
      });
      counter++;
    }

    if (exists) {
      throw new Error(
        `Unable to generate unique slug for "${baseSlug}" after ${MAX_ATTEMPTS} attempts`,
      );
    }

    return slug;
  }

  async createOrganization(
    userId: number,
    createOrgDto: CreateOrganizationDto,
  ) {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    let slug = createOrgDto.slug.toLowerCase().trim();

    if (!slug) {
      slug = this.generateSlug(createOrgDto.name);
    }

    this.validateSlug(slug);

    const existingOrg = await this.organizationRepository.findOne({
      where: { slug },
    });

    if (existingOrg) {
      throw new ConflictException(
        `Organization slug "${slug}" already exists. Please choose a different slug.`,
      );
    }

    const currency = createOrgDto.currency || DEFAULT_CONFIG.currency;
    const currencySymbol =
      createOrgDto.currencySymbol || this.getCurrencySymbol(currency);
    const timezone = createOrgDto.timezone || DEFAULT_CONFIG.timezone;
    const dateFormat = createOrgDto.dateFormat || DEFAULT_CONFIG.dateFormat;
    const financialYearStart =
      createOrgDto.financialYearStart || DEFAULT_CONFIG.financialYearStart;

    const organization = this.organizationRepository.create({
      name: createOrgDto.name,
      slug,
      logo: createOrgDto.logo,
      url: createOrgDto.url,
      createdBy: userId,
      country: createOrgDto.country,
      state: createOrgDto.state,
      city: createOrgDto.city,
      street: createOrgDto.street,
      postalCode: createOrgDto.postalCode,
      currency,
      currencySymbol,
      timezone,
      dateFormat,
      financialYearStart,
      users: [user],
    });

    try {
      await this.organizationRepository.save(organization);

      // Initialize default agents for the organization
      const agentTypes = Object.values(AgentType);
      const agentConfigs = agentTypes.map((agentType) => {
        return this.agentConfigRepository.create({
          organizationId: organization.id,
          agentType: agentType,
          isEnabled: agentType === AgentType.FINANCE, // Only Finance is enabled by default
        });
      });

      await this.agentConfigRepository.save(agentConfigs);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      if (message.includes('ER_DUP_ENTRY') || message.includes('Duplicate')) {
        throw new ConflictException(
          `Organization slug "${slug}" already exists. Please choose a different slug.`,
        );
      }

      throw error;
    }

    return {
      message: 'Organization created successfully',
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdBy: organization.createdBy,
        currency,
        timezone,
        dateFormat,
        financialYearStart,
      },
    };
  }
  async validateSlugAvailability(slug: string): Promise<{
    available: boolean;
    slug: string;
    message: string;
    suggestions?: string[];
  }> {
    const normalizedSlug = slug.toLowerCase().trim();

    try {
      this.validateSlug(normalizedSlug);
    } catch (error: unknown) {
      const errorMessage =
        error instanceof BadRequestException
          ? error.getResponse()
          : 'Invalid slug format';

      return {
        available: false,
        slug: normalizedSlug,
        message:
          typeof errorMessage === 'string'
            ? errorMessage
            : 'Invalid slug format',
      };
    }

    const isAvailable = await this.checkSlugAvailability(normalizedSlug);

    if (isAvailable) {
      return {
        available: true,
        slug: normalizedSlug,
        message: `Slug "${normalizedSlug}" is available`,
      };
    } else {
      const suggestions: string[] = [];
      for (let i = 1; i <= 3; i++) {
        const suggestion = `${normalizedSlug}-${i}`;
        const isSuggestionAvailable =
          await this.checkSlugAvailability(suggestion);
        if (isSuggestionAvailable) {
          suggestions.push(suggestion);
        }
      }

      return {
        available: false,
        slug: normalizedSlug,
        message: `Slug "${normalizedSlug}" is already taken`,
        suggestions,
      };
    }
  }

  async getOrganizationBySlug(slug: string) {
    const organization = await this.organizationRepository.findOne({
      where: { slug: slug.toLowerCase().trim() },
      relations: ['users'],
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }

  async getUserOrganizations(userId: number) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      organizations: user.organizations,
    };
  }

  async updateOrganization(
    userId: number,
    organizationId: number,
    updateOrgDto: UpdateOrganizationDto,
  ) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    if (organization.createdBy !== userId) {
      throw new ForbiddenException(
        'Only superadmin can update organization settings',
      );
    }

    if (updateOrgDto.name !== undefined) {
      organization.name = updateOrgDto.name;
    }
    if (updateOrgDto.logo !== undefined) {
      organization.logo = updateOrgDto.logo;
    }
    if (updateOrgDto.url !== undefined) {
      organization.url = updateOrgDto.url;
    }
    if (updateOrgDto.currency !== undefined) {
      organization.currency = updateOrgDto.currency;
    }
    if (updateOrgDto.currencySymbol !== undefined) {
      organization.currencySymbol = updateOrgDto.currencySymbol;
    }
    if (updateOrgDto.timezone !== undefined) {
      organization.timezone = updateOrgDto.timezone;
    }
    if (updateOrgDto.timezoneOffset !== undefined) {
      organization.timezoneOffset = updateOrgDto.timezoneOffset;
    }
    if (updateOrgDto.dateFormat !== undefined) {
      organization.dateFormat = updateOrgDto.dateFormat;
    }
    if (updateOrgDto.financialYearStart !== undefined) {
      organization.financialYearStart = updateOrgDto.financialYearStart;
    }
    if (updateOrgDto.country !== undefined) {
      organization.country = updateOrgDto.country;
    }
    if (updateOrgDto.state !== undefined) {
      organization.state = updateOrgDto.state;
    }
    if (updateOrgDto.city !== undefined) {
      organization.city = updateOrgDto.city;
    }
    if (updateOrgDto.street !== undefined) {
      organization.street = updateOrgDto.street;
    }
    if (updateOrgDto.postalCode !== undefined) {
      organization.postalCode = updateOrgDto.postalCode;
    }

    await this.organizationRepository.save(organization);

    return {
      message: 'Organization updated successfully',
      organization,
    };
  }

  async getOrganizationDetails(organizationId: number) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
      relations: ['users'],
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }

  async getOrganizationMembers(
    userId: number,
    organizationId: number,
    page: number = 1,
    limit: number = 10,
    status?: string,
    search?: string,
    role?: string,
  ) {
    if (status) {
      this.validateMemberStatus(status);
    }
    if (role) {
      this.validateMemberRole(role);
    }

    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const isSuperAdmin = organization.createdBy === userId;
    let siteIds: number[] = [];

    if (!isSuperAdmin) {
      const managedSites = await this.siteMemberRepository.find({
        where: {
          userId,
          role: SiteMemberRole.SITE_ADMIN,
          status: InvitationStatus.ACTIVE,
          site: { organizationId },
        },
        select: ['siteId'],
      });

      siteIds = managedSites.map((m) => m.siteId);

      if (siteIds.length === 0) {
        throw new ForbiddenException(
          'Only organization/site admin can view members',
        );
      }
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const offset = (page - 1) * limit;

    const queryBuilder = this.siteMemberRepository
      .createQueryBuilder('member')
      .innerJoin('member.site', 'site')
      .leftJoin('member.user', 'user')
      .where('site.organizationId = :organizationId', { organizationId });

    if (!isSuperAdmin && siteIds.length > 0) {
      queryBuilder.andWhere('site.id IN (:...siteIds)', { siteIds });
    }

    if (status) {
      queryBuilder.andWhere('member.status = :status', {
        status: status.toUpperCase(),
      });
    }

    if (role) {
      queryBuilder.andWhere('member.role = :role', {
        role: role.toLowerCase(),
      });
    }

    if (search) {
      queryBuilder.andWhere(
        '(LOWER(COALESCE(user.name, member.email)) LIKE LOWER(:search) OR LOWER(member.email) LIKE LOWER(:search))',
        { search: `%${search}%` },
      );
    }

    const countQuery = queryBuilder.clone();
    const countResult = await countQuery
      .select('COUNT(DISTINCT member.email)', 'count')
      .getRawOne<{ count: string }>();
    const total = parseInt(countResult?.count || '0', 10);

    const subQuery = queryBuilder
      .clone()
      .select('member.email', 'email')
      .addSelect('MAX(member.id)', 'maxId')
      .groupBy('member.email')
      .orderBy('MAX(member.createdAt)', 'DESC')
      .limit(limit)
      .offset(offset);

    const subQuerySql = subQuery.getQuery();
    const subQueryParams = subQuery.getParameters();

    const members = await this.siteMemberRepository
      .createQueryBuilder('member')
      .innerJoin(`(${subQuerySql})`, 'grouped', 'member.id = grouped.maxId')
      .setParameters(subQueryParams)
      .leftJoinAndSelect('member.user', 'user')
      .leftJoinAndSelect('member.site', 'site')
      .orderBy(`CASE WHEN member.role = 'superadmin' THEN 0 ELSE 1 END`, 'ASC')
      .addOrderBy('member.createdAt', 'DESC')
      .getMany();

    const formattedMembers = members.map((member) => ({
      id: member.id,
      email: member.email,
      name: member.user?.name || 'Pending',
      status: member.status,
      role: member.role,
      dateJoined: member.dateJoined,
      createdAt: member.createdAt,
      profilePicture: member.user?.profilePicture || null,
      siteName: member.site?.name || null,
      siteId: member.site?.id || null,
    }));

    const totalPages = Math.ceil(total / limit);

    return {
      message: `Found ${total} unique member(s) in organization, showing ${formattedMembers.length}`,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
      members: formattedMembers,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
    };
  }

  async removeOrganizationMember(
    userId: number,
    organizationId: number,
    memberId: number,
  ) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const isSuperAdmin = organization.createdBy === userId;

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId },
      relations: ['site'],
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    if (member.site.organizationId !== organizationId) {
      throw new ForbiddenException(
        'Member does not belong to this organization',
      );
    }

    if (!isSuperAdmin) {
      const userSiteRole = await this.siteMemberRepository.findOne({
        where: {
          userId,
          siteId: member.siteId,
          role: SiteMemberRole.SITE_ADMIN,
          status: InvitationStatus.ACTIVE,
        },
      });

      if (!userSiteRole) {
        throw new ForbiddenException(
          'Only organization/site admin can remove members',
        );
      }
    }

    if (member.role === SiteMemberRole.SUPERADMIN) {
      throw new ForbiddenException('Cannot remove superadmin');
    }

    const email = member.email;
    await this.siteMemberRepository.remove(member);

    return {
      message: `Member ${email} removed from organization`,
    };
  }

  async resendMemberInvitation(
    userId: number,
    organizationId: number,
    memberId: number,
  ) {
    const organization = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    const isSuperAdmin = organization.createdBy === userId;

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId },
      relations: ['site', 'site.organization', 'inviter'],
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    if (member.site.organizationId !== organizationId) {
      throw new ForbiddenException(
        'Member does not belong to this organization',
      );
    }

    if (!isSuperAdmin) {
      const userSiteRole = await this.siteMemberRepository.findOne({
        where: {
          userId,
          siteId: member.siteId,
          role: SiteMemberRole.SITE_ADMIN,
          status: InvitationStatus.ACTIVE,
        },
      });

      if (!userSiteRole) {
        throw new ForbiddenException(
          'Only organization/site admin can resend invitations',
        );
      }
    }

    if (member.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Can only resend invitations for pending members',
      );
    }

    const invitationToken: string = randomBytes(16).toString('hex');
    const invitationTokenExpiry: Date = new Date();
    invitationTokenExpiry.setDate(invitationTokenExpiry.getDate() + 7);

    member.invitationToken = invitationToken;
    member.invitationTokenExpiry = invitationTokenExpiry;
    await this.siteMemberRepository.save(member);

    const inviter = await this.userRepository.findOne({
      where: { id: userId },
    });

    await this.emailService.sendSiteInvitation(
      member.email,
      member.site,
      member.role,
      invitationToken,
      inviter?.name || inviter?.email || 'Admin',
    );

    return {
      message: `Invitation resent to ${member.email}`,
      invitationToken,
    };
  }
}
