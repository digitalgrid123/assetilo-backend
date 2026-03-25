import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Site } from '../entities/site.entity';
import { Organization } from '../entities/organization.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../entities/site-member.entity';
import { User } from '../../auth/entities/user.entity';
import { CreateSiteDto } from '../dto/create-site.dto';
import { UpdateSiteDto } from '../dto/update-site.dto';
import { InviteUsersDto } from '../dto/invite-users.dto';
import { UpdateMemberRoleDto } from '../dto/update-member-role.dto';
import { UpdateMemberStatusDto } from '../dto/update-member-status.dto';
import { EmailService } from '../../email/email.service';
import { DefaultAttributesSeeder } from '../../global-attributes/services/default-attributes.seeder';
import { randomBytes } from 'crypto';
import { PermissionService } from '../../shared/services/permission.service';

export interface InvitationInfo {
  id: number;
  email: string;
  role: string;
  status: string;
  expiresAt: Date | null | undefined;
  site: {
    id: number;
    name: string;
    systemCode: string;
    city: string | null;
    state: string | null;
    country: string | null;
    iconColor: string | null;
    memberCount: number;
  };
  organization: {
    id: number;
    name: string;
    slug: string;
    logo: string | null;
    createdBy: number;
  };
  inviter: {
    name: string | null | undefined;
    email: string;
    profilePicture: string | null | undefined;
  } | null;
  invitedFrom: {
    organizationId: number;
    organizationName: string;
    organizationSlug: string;
    siteId: number;
    siteName: string;
  };
}

export interface UserRoleData {
  role: string;
  isOrganizationOwner: boolean;
  siteId: number;
}

@Injectable()
export class SiteService {
  private readonly logger = new Logger(SiteService.name);

  constructor(
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private emailService: EmailService,
    private defaultAttributesSeeder: DefaultAttributesSeeder,
    private permissionService: PermissionService,
    private readonly dataSource: DataSource,
  ) {}

  private generateInvitationToken(): string {
    return randomBytes(16).toString('hex');
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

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

  private async generateSystemCode(organizationId: number): Promise<string> {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    const initials = org.name
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 3)
      .toUpperCase();

    let counter = 1;
    let systemCode = `${initials}-S-${counter}`;

    let exists = await this.siteRepository.findOne({
      where: { systemCode },
    });

    while (exists) {
      counter++;
      systemCode = `${initials}-S-${counter}`;
      exists = await this.siteRepository.findOne({
        where: { systemCode },
      });
    }

    return systemCode;
  }

  private async isSuperAdmin(
    userId: number,
    organizationId: number,
  ): Promise<boolean> {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });
    return org?.createdBy === userId;
  }

  private async canManageSite(
    userId: number,
    siteId: number,
  ): Promise<boolean> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) return false;

    if (site.organization.createdBy === userId) return true;

    const member = await this.siteMemberRepository.findOne({
      where: {
        siteId,
        userId,
        status: InvitationStatus.ACTIVE,
      },
      relations: ['site', 'site.organization'],
    });

    return !!member && member.role !== SiteMemberRole.GENERAL_USER;
  }

  async createSite(
    userId: number,
    organizationId: number,
    createSiteDto: CreateSiteDto,
  ) {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    const isSuperAdmin = await this.isSuperAdmin(userId, organizationId);
    if (!isSuperAdmin) {
      throw new ForbiddenException(
        'Only organization superadmin can create sites',
      );
    }

    const systemCode = await this.generateSystemCode(organizationId);

    const site = this.siteRepository.create({
      name: createSiteDto.name,
      iconColor: createSiteDto.iconColor,
      systemCode,
      country: createSiteDto.country,
      state: createSiteDto.state,
      city: createSiteDto.city,
      street: createSiteDto.street,
      postalCode: createSiteDto.postalCode,
      organizationId,
    });

    const savedSite = await this.siteRepository.save(site);

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const siteMember = this.siteMemberRepository.create({
      siteId: savedSite.id,
      userId: userId,
      email: user.email,
      role: SiteMemberRole.SUPERADMIN,
      status: InvitationStatus.ACTIVE,
      dateJoined: new Date(),
      invitedBy: userId,
    });

    await this.siteMemberRepository.save(siteMember);

    try {
      await this.defaultAttributesSeeder.seedAllDefaults(
        savedSite.id,
        organizationId,
        userId,
      );
      this.logger.log(`Default attributes seeded for site ${savedSite.id}`);
    } catch (error) {
      this.logger.error(
        `Error seeding default attributes for site ${savedSite.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      try {
        await this.siteMemberRepository.remove(siteMember);
        await this.siteRepository.remove(savedSite);
        this.logger.log(
          `Rolled back site ${savedSite.id} creation due to seeding failure`,
        );
      } catch (rollbackError) {
        this.logger.error(
          `Failed to rollback site creation: ${
            rollbackError instanceof Error
              ? rollbackError.message
              : String(rollbackError)
          }`,
        );
      }
      throw new Error(
        `Failed to initialize site: ${
          error instanceof Error ? error.message : String(error)
        }`,
        { cause: error },
      );
    }

    return {
      message: 'Site created successfully',
      site: savedSite,
    };
  }

  async getSitesByOrganization(
    userId: number,
    organizationId: number,
    page?: number,
    limit?: number,
    search?: string,
    fields?: string,
  ) {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    let query = this.siteRepository
      .createQueryBuilder('site')
      .where('site.organizationId = :organizationId', { organizationId });

    if (org.createdBy !== userId) {
      query = query
        .innerJoin('site.members', 'members')
        .andWhere('members.userId = :userId', { userId });
    }

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(site.name) LIKE LOWER(:search) OR ' +
          'LOWER(site.systemCode) LIKE LOWER(:search) OR ' +
          'LOWER(site.city) LIKE LOWER(:search) OR ' +
          'LOWER(site.country) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    if (fields) {
      const allowedFields = ['id', 'name', 'iconColor', 'systemCode'];
      const requestedFields = fields.split(',').map((f) => f.trim());
      const validFields = requestedFields.filter((f) =>
        allowedFields.includes(f),
      );

      if (validFields.length > 0) {
        query = query.select(validFields.map((f) => `site.${f}`));
      }
    }

    query = query.orderBy('site.createdAt', 'DESC');

    const shouldPaginate = page !== undefined && limit !== undefined;

    if (shouldPaginate) {
      const validPage = Math.max(1, Math.floor(page));
      const validLimit = Math.max(1, Math.min(100, Math.floor(limit)));
      const skip = (validPage - 1) * validLimit;

      const [sites, total] = await query
        .skip(skip)
        .take(validLimit)
        .getManyAndCount();

      const totalPages = Math.ceil(total / validLimit);

      return {
        sites,
        pagination: {
          page: validPage,
          limit: validLimit,
          total,
          totalPages,
          hasNextPage: validPage < totalPages,
          hasPrevPage: validPage > 1,
        },
      };
    }

    const sites = await query.getMany();
    return { sites };
  }

  async getSiteDetails(userId: number, siteId: number) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['members', 'members.user', 'organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canAccess =
      site.organization?.createdBy === userId ||
      site.members?.some((m) => m.userId === userId);

    if (!canAccess) {
      throw new ForbiddenException('Access denied');
    }

    return site;
  }

  async updateSite(
    userId: number,
    siteId: number,
    updateSiteDto: UpdateSiteDto,
  ) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException('Only site/organization admin can update');
    }

    if (updateSiteDto.name !== undefined) site.name = updateSiteDto.name;
    if (updateSiteDto.iconColor !== undefined)
      site.iconColor = updateSiteDto.iconColor;
    if (updateSiteDto.country !== undefined)
      site.country = updateSiteDto.country;
    if (updateSiteDto.state !== undefined) site.state = updateSiteDto.state;
    if (updateSiteDto.city !== undefined) site.city = updateSiteDto.city;
    if (updateSiteDto.street !== undefined) site.street = updateSiteDto.street;
    if (updateSiteDto.postalCode !== undefined)
      site.postalCode = updateSiteDto.postalCode;

    await this.siteRepository.save(site);
    await this.permissionService.invalidateSiteCache(siteId);

    return {
      message: 'Site updated successfully',
      site,
    };
  }

  async deleteSite(userId: number, siteId: number) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const isSuperAdmin = await this.isSuperAdmin(userId, site.organizationId);
    if (!isSuperAdmin) {
      throw new ForbiddenException(
        'Only organization superadmin can delete sites',
      );
    }

    await this.siteRepository.remove(site);

    return { message: 'Site deleted successfully' };
  }

  async inviteUsersToSite(
    userId: number,
    siteId: number,
    inviteUsersDto: InviteUsersDto,
  ) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException('Only site/organization admin can invite');
    }

    const inviter = await this.userRepository.findOne({
      where: { id: userId },
    });

    const invitations: SiteMember[] = [];
    const skippedEmails: Array<{ email: string; reason: string }> = [];

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('SERIALIZABLE');

    try {
      for (const email of inviteUsersDto.emails) {
        if (!this.isValidEmail(email)) {
          skippedEmails.push({ email, reason: 'Invalid email format' });
          continue;
        }

        const existingMember = await queryRunner.manager.findOne(SiteMember, {
          where: { siteId, email },
        });

        if (existingMember) {
          if (existingMember.status === InvitationStatus.ACTIVE) {
            skippedEmails.push({ email, reason: 'Already a member' });
          } else if (existingMember.status === InvitationStatus.PENDING) {
            skippedEmails.push({ email, reason: 'Already invited' });
          } else if (existingMember.status === InvitationStatus.REJECTED) {
            skippedEmails.push({
              email,
              reason: 'Previously rejected invitation',
            });
          }
          continue;
        }

        const user = await this.userRepository.findOne({
          where: { email },
        });

        const invitationToken = this.generateInvitationToken();
        const invitationTokenExpiry = new Date();
        invitationTokenExpiry.setDate(invitationTokenExpiry.getDate() + 7);

        const siteMember = this.siteMemberRepository.create({
          siteId,
          userId: user?.id || null,
          email,
          role: inviteUsersDto.role,
          status: InvitationStatus.PENDING,
          invitedBy: userId,
          invitationToken,
          invitationTokenExpiry,
        });

        await queryRunner.manager.save(siteMember);
        invitations.push(siteMember);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    await Promise.allSettled(
      invitations.map((inv) =>
        this.emailService
          .sendSiteInvitation(
            inv.email,
            site,
            inviteUsersDto.role,
            inv.invitationToken!,
            inviter?.name || inviter?.email,
          )
          .catch((err: unknown) => {
            this.logger.warn(
              `Failed to send invitation email to ${inv.email}: ${
                err instanceof Error ? err.message : String(err)
              }`,
            );
          }),
      ),
    );

    return {
      message: `Invitations sent to ${invitations.length} user(s)`,
      invitations: invitations.map((inv) => ({
        id: inv.id,
        email: inv.email,
        role: inv.role,
        status: inv.status,
        invitationToken: inv.invitationToken,
      })),
      skipped: skippedEmails.length > 0 ? skippedEmails : undefined,
    };
  }

  async getSiteMembers(
    userId: number,
    siteId: number,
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

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only site/organization admin can view members',
      );
    }

    if (page < 1) page = 1;
    if (limit < 1) limit = 1;
    if (limit > 100) limit = 100;

    const offset = (page - 1) * limit;

    const queryBuilder = this.siteMemberRepository
      .createQueryBuilder('member')
      .leftJoin('member.user', 'user')
      .where('member.siteId = :siteId', { siteId });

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

    const members = await queryBuilder
      .leftJoinAndSelect('member.user', 'userData')
      .orderBy('member.role', 'ASC')
      .addOrderBy('member.createdAt', 'DESC')
      .skip(offset)
      .take(limit)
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
      userId: member.userId,
    }));

    const totalPages = Math.ceil(total / limit);

    return {
      message: `Found ${total} member(s) in site, showing ${formattedMembers.length}`,
      site: {
        id: site.id,
        name: site.name,
        systemCode: site.systemCode,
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

  async updateMemberRole(
    userId: number,
    siteId: number,
    memberId: number,
    updateRoleDto: UpdateMemberRoleDto,
  ) {
    await this.permissionService.isAdminOrAbove(userId, siteId);

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId, siteId },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    if (member.role === SiteMemberRole.SUPERADMIN && member.userId !== userId) {
      throw new ForbiddenException('Cannot change SUPERADMIN role');
    }

    member.role = updateRoleDto.role;
    await this.siteMemberRepository.save(member);

    if (member.userId) {
      await this.permissionService.invalidateUserRoleCache(
        member.userId,
        siteId,
      );
    }

    return {
      message: 'Member role updated successfully',
      member,
    };
  }

  async updateMemberStatus(
    userId: number,
    siteId: number,
    memberId: number,
    updateStatusDto: UpdateMemberStatusDto,
  ) {
    await this.permissionService.isAdminOrAbove(userId, siteId);

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId, siteId },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    member.status = updateStatusDto.status;
    if (
      updateStatusDto.status === InvitationStatus.ACTIVE &&
      !member.dateJoined
    ) {
      member.dateJoined = new Date();
    }

    await this.siteMemberRepository.save(member);

    if (member.userId) {
      await this.permissionService.invalidateUserRoleCache(
        member.userId,
        siteId,
      );
    }

    return {
      message: 'Member status updated successfully',
      member,
    };
  }

  async removeSiteMember(userId: number, siteId: number, memberId: number) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only site/organization admin can remove members',
      );
    }

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId, siteId },
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    if (member.role === SiteMemberRole.SUPERADMIN) {
      throw new ForbiddenException('Cannot remove SUPERADMIN');
    }

    const email = member.email;
    await this.siteMemberRepository.remove(member);

    return {
      message: `Member ${email} removed from site`,
    };
  }

  async resendMemberInvitation(
    userId: number,
    siteId: number,
    memberId: number,
  ) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only site/organization admin can resend invitations',
      );
    }

    const member = await this.siteMemberRepository.findOne({
      where: { id: memberId, siteId },
      relations: ['site', 'site.organization', 'inviter'],
    });

    if (!member) {
      throw new NotFoundException('Member not found');
    }

    if (member.status !== InvitationStatus.PENDING) {
      throw new BadRequestException(
        'Can only resend invitations for pending members',
      );
    }

    const invitationToken: string = this.generateInvitationToken();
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

  async getInvitationByToken(
    token: string,
  ): Promise<{ invitation: InvitationInfo }> {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
      relations: ['site', 'site.organization', 'inviter'],
    });

    if (!invitation) {
      throw new BadRequestException({
        message: 'Invitation not found or has been deleted',
        code: 'INVITATION_NOT_FOUND',
      });
    }

    if (!invitation.invitationToken) {
      throw new BadRequestException({
        message: 'This invitation token is no longer valid',
        code: 'INVITATION_TOKEN_CLEARED',
      });
    }

    if (
      invitation.invitationTokenExpiry &&
      new Date() > invitation.invitationTokenExpiry
    ) {
      throw new BadRequestException({
        message: 'Invitation has expired. Please request a new invitation.',
        code: 'INVITATION_EXPIRED',
        expiresAt: invitation.invitationTokenExpiry,
      });
    }

    const statusStr = String(invitation.status);
    if (statusStr === String(InvitationStatus.ACTIVE)) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
        acceptedAt: invitation.invitationAcceptedAt,
        dateJoined: invitation.dateJoined,
      });
    }

    if (statusStr === String(InvitationStatus.REJECTED)) {
      throw new BadRequestException({
        message:
          'Invitation has been rejected. Contact the site admin to request a new invitation.',
        code: 'INVITATION_REJECTED',
        rejectedAt: invitation.updatedAt,
      });
    }

    const memberCount = await this.siteMemberRepository.count({
      where: {
        siteId: invitation.site.id,
        status: InvitationStatus.ACTIVE,
      },
    });

    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.invitationTokenExpiry,
        site: {
          id: invitation.site.id,
          name: invitation.site.name,
          systemCode: invitation.site.systemCode,
          city: invitation.site.city || null,
          state: invitation.site.state || null,
          country: invitation.site.country || null,
          iconColor: invitation.site.iconColor || null,
          memberCount,
        },
        organization: {
          id: invitation.site.organization.id,
          name: invitation.site.organization.name,
          slug: invitation.site.organization.slug,
          logo: invitation.site.organization.logo || null,
          createdBy: invitation.site.organization.createdBy,
        },
        inviter: invitation.inviter
          ? {
              name: invitation.inviter.name || null,
              email: invitation.inviter.email,
              profilePicture: invitation.inviter.profilePicture || null,
            }
          : null,
        invitedFrom: {
          organizationId: invitation.site.organization.id,
          organizationName: invitation.site.organization.name,
          organizationSlug: invitation.site.organization.slug,
          siteId: invitation.site.id,
          siteName: invitation.site.name,
        },
      },
    };
  }

  async verifyInvitationForUser(token: string, userId: number) {
    const invitationData = await this.getInvitationByToken(token);
    const invitation = invitationData.invitation;

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const emailMatches = user.email === invitation.email;

    const siteMember = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
    });

    if (emailMatches && siteMember && !siteMember.userId) {
      siteMember.userId = userId;
      await this.siteMemberRepository.save(siteMember);
    }

    return {
      invitation,
      verification: {
        userEmail: user.email,
        emailMatches,
        canAccept:
          emailMatches &&
          String(invitation.status) === String(InvitationStatus.PENDING),
        userIsLoggedIn: true,
      },
      message: emailMatches
        ? 'Email matches. You can accept this invitation.'
        : `This invitation is for ${invitation.email}. Please log in with that email.`,
    };
  }

  async acceptInvitationByToken(
    token: string,
    userId: number,
  ): Promise<{
    message: string;
    site: { id: number; name: string; systemCode: string };
    organization: { id: number; name: string; slug: string };
    role: string;
  }> {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
      relations: ['site', 'site.organization'],
    });

    if (!invitation) {
      throw new BadRequestException({
        message: 'Invitation not found',
        code: 'INVITATION_NOT_FOUND',
      });
    }

    if (
      invitation.invitationTokenExpiry &&
      new Date() > invitation.invitationTokenExpiry
    ) {
      throw new BadRequestException({
        message: 'Invitation has expired',
        code: 'INVITATION_EXPIRED',
      });
    }

    const statusStr = String(invitation.status);
    if (statusStr === String(InvitationStatus.ACTIVE)) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
        acceptedAt: invitation.invitationAcceptedAt,
      });
    }

    if (statusStr === String(InvitationStatus.REJECTED)) {
      throw new BadRequestException({
        message: 'This invitation was rejected',
        code: 'INVITATION_REJECTED',
      });
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.email !== invitation.email) {
      throw new ForbiddenException({
        message: `This invitation is for ${invitation.email}`,
        code: 'EMAIL_MISMATCH',
        invitationEmail: invitation.email,
        userEmail: user.email,
      });
    }

    if (!user.organizations) {
      user.organizations = [];
    }

    const alreadyInOrg = user.organizations.some(
      (org) => org.id === invitation.site.organization.id,
    );

    if (!alreadyInOrg) {
      const organization = await this.organizationRepository.findOne({
        where: { id: invitation.site.organization.id },
      });

      if (organization) {
        user.organizations.push(organization);
        await this.userRepository.save(user);
      }
    }

    invitation.userId = userId;
    invitation.status = InvitationStatus.ACTIVE;
    invitation.invitationAcceptedAt = new Date();
    invitation.dateJoined = new Date();

    await this.siteMemberRepository.save(invitation);

    return {
      message: 'Invitation accepted successfully',
      site: {
        id: invitation.site.id,
        name: invitation.site.name,
        systemCode: invitation.site.systemCode,
      },
      organization: {
        id: invitation.site.organization.id,
        name: invitation.site.organization.name,
        slug: invitation.site.organization.slug,
      },
      role: invitation.role,
    };
  }

  async rejectInvitationByToken(token: string, userId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
      relations: ['site', 'inviter'],
    });

    if (!invitation) {
      throw new NotFoundException({
        message: 'Invitation not found',
        code: 'INVITATION_NOT_FOUND',
      });
    }

    if (
      invitation.invitationTokenExpiry &&
      new Date() > invitation.invitationTokenExpiry
    ) {
      throw new BadRequestException({
        message: 'Invitation has expired',
        code: 'INVITATION_EXPIRED',
      });
    }

    const statusStr = String(invitation.status);
    if (statusStr === String(InvitationStatus.ACTIVE)) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
      });
    }

    if (statusStr === String(InvitationStatus.REJECTED)) {
      throw new BadRequestException({
        message: 'Invitation has already been rejected',
        code: 'INVITATION_ALREADY_REJECTED',
      });
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.email !== invitation.email) {
      throw new ForbiddenException({
        message: `This invitation is for ${invitation.email}. Please log in with that email.`,
        code: 'EMAIL_MISMATCH',
        invitationEmail: invitation.email,
        userEmail: user.email,
      });
    }

    invitation.status = InvitationStatus.REJECTED;
    await this.siteMemberRepository.save(invitation);
    // production log aggregators but don't break the rejection flow
    if (invitation.inviter && invitation.inviter.email) {
      try {
        await this.emailService.sendInvitationRejectionNotification(
          invitation.inviter.email,
          user.email,
          invitation.site.name,
          user.name,
        );
      } catch (error) {
        this.logger.warn(
          `Failed to send rejection notification to ${invitation.inviter.email}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return { message: 'Invitation rejected successfully' };
  }

  async acceptInvitation(userId: number, invitationId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { id: invitationId },
      relations: ['site', 'site.organization'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.userId && invitation.userId !== userId) {
      throw new ForbiddenException('Cannot accept invitation for other users');
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['organizations'],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.organizations) {
      user.organizations = [];
    }

    const alreadyInOrg = user.organizations.some(
      (org) => org.id === invitation.site.organization.id,
    );

    if (!alreadyInOrg) {
      const organization = await this.organizationRepository.findOne({
        where: { id: invitation.site.organization.id },
      });

      if (organization) {
        user.organizations.push(organization);
        await this.userRepository.save(user);
      }
    }

    invitation.userId = userId;
    invitation.email = user.email;
    invitation.status = InvitationStatus.ACTIVE;
    invitation.invitationAcceptedAt = new Date();
    invitation.dateJoined = new Date();

    await this.siteMemberRepository.save(invitation);

    return {
      message: 'Invitation accepted successfully',
      site: {
        id: invitation.site.id,
        name: invitation.site.name,
        systemCode: invitation.site.systemCode,
      },
      organization: {
        id: invitation.site.organization.id,
        name: invitation.site.organization.name,
        slug: invitation.site.organization.slug,
      },
      role: invitation.role,
    };
  }

  async rejectInvitation(userId: number, invitationId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { id: invitationId },
      relations: ['site', 'inviter'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.userId && invitation.userId !== userId) {
      throw new ForbiddenException('Cannot reject invitation for other users');
    }

    invitation.status = InvitationStatus.REJECTED;
    await this.siteMemberRepository.save(invitation);
    if (invitation.inviter && invitation.inviter.email) {
      try {
        const invitedUser = await this.userRepository.findOne({
          where: { id: userId },
        });

        await this.emailService.sendInvitationRejectionNotification(
          invitation.inviter.email,
          invitation.email,
          invitation.site.name,
          invitedUser?.name,
        );
      } catch (error) {
        this.logger.warn(
          `Failed to send rejection notification to ${invitation.inviter.email}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return { message: 'Invitation rejected successfully' };
  }

  async getUserSites(userId: number) {
    const sites = await this.siteRepository
      .createQueryBuilder('site')
      .innerJoin('site.members', 'member')
      .where('member.userId = :userId', { userId })
      .andWhere('member.status = :status', { status: InvitationStatus.ACTIVE })
      .leftJoinAndSelect('site.organization', 'organization')
      .leftJoinAndSelect('site.members', 'allMembers')
      .orderBy('site.createdAt', 'DESC')
      .getMany();

    return { sites };
  }

  async getCurrentUserRoleInSite(
    userId: number,
    siteId: number,
  ): Promise<UserRoleData | null> {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization', 'members'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const member = site.members?.find((m) => m.userId === userId);
    const isOrgOwner = site.organization?.createdBy === userId;

    if (!member && !isOrgOwner) {
      throw new ForbiddenException('User is not a member of this site');
    }

    return {
      siteId,
      role: member?.role || 'organization_owner',
      isOrganizationOwner: isOrgOwner,
    };
  }
}
