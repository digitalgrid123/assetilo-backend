import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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
import { randomBytes } from 'crypto';

@Injectable()
export class SiteService {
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
  ) {}

  private generateInvitationToken(): string {
    return randomBytes(16).toString('hex');
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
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
        role: SiteMemberRole.SITE_ADMIN,
      },
    });

    return !!member;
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

    return {
      message: 'Site created successfully',
      site: {
        id: savedSite.id,
        name: savedSite.name,
        systemCode: savedSite.systemCode,
        country: savedSite.country,
        state: savedSite.state,
        city: savedSite.city,
      },
    };
  }

  async getSitesByOrganization(userId: number, organizationId: number) {
    const org = await this.organizationRepository.findOne({
      where: { id: organizationId },
    });

    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    let query = this.siteRepository
      .createQueryBuilder('site')
      .leftJoinAndSelect('site.members', 'members')
      .where('site.organizationId = :organizationId', { organizationId });

    if (org.createdBy !== userId) {
      query = query.andWhere('members.userId = :userId', { userId });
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

    for (const email of inviteUsersDto.emails) {
      if (!this.isValidEmail(email)) {
        skippedEmails.push({ email, reason: 'Invalid email format' });
        continue;
      }

      const existingMember = await this.siteMemberRepository.findOne({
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

      await this.siteMemberRepository.save(siteMember);
      invitations.push(siteMember);

      await this.emailService.sendSiteInvitation(
        email,
        site,
        inviteUsersDto.role,
        invitationToken,
        inviter?.name || inviter?.email,
      );
    }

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

  async getInvitationByToken(token: string) {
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

    if (invitation.status === InvitationStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
        acceptedAt: invitation.invitationAcceptedAt,
        dateJoined: invitation.dateJoined,
      });
    }

    if (invitation.status === InvitationStatus.REJECTED) {
      throw new BadRequestException({
        message:
          'Invitation has been rejected. Contact the site admin to request a new invitation.',
        code: 'INVITATION_REJECTED',
        rejectedAt: invitation.updatedAt,
      });
    }

    const activeMembersCount = await this.siteMemberRepository.count({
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
          city: invitation.site.city,
          state: invitation.site.state,
          country: invitation.site.country,
          activeMembersCount,
          iconColor: invitation.site.iconColor,
        },
        organization: {
          id: invitation.site.organization.id,
          name: invitation.site.organization.name,
          slug: invitation.site.organization.slug,
        },
        inviter: invitation.inviter
          ? {
              name: invitation.inviter.name,
              email: invitation.inviter.email,
            }
          : null,
      },
    };
  }

  async verifyInvitationForUser(token: string, userId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
      relations: ['site', 'site.organization', 'inviter'],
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
        expiresAt: invitation.invitationTokenExpiry,
      });
    }

    if (invitation.status === InvitationStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
        acceptedAt: invitation.invitationAcceptedAt,
        dateJoined: invitation.dateJoined,
      });
    }

    if (invitation.status === InvitationStatus.REJECTED) {
      throw new BadRequestException({
        message:
          'Invitation has been rejected. Contact the site admin to request a new invitation.',
        code: 'INVITATION_REJECTED',
        rejectedAt: invitation.updatedAt,
      });
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const emailMatches = user.email === invitation.email;

    if (emailMatches && !invitation.userId) {
      invitation.userId = userId;
      await this.siteMemberRepository.save(invitation);
    }

    // ✅ Count only ACTIVE members in this site
    const activeMemberCount = await this.siteMemberRepository.count({
      where: {
        site: { id: invitation.site.id },
        status: InvitationStatus.ACTIVE,
      },
    });

    return {
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status: invitation.status,
        site: {
          id: invitation.site.id,
          name: invitation.site.name,
          systemCode: invitation.site.systemCode,
          iconColor: invitation.site.iconColor,
          city: invitation.site.city,
          state: invitation.site.state,
          country: invitation.site.country,
          memberCount: activeMemberCount, // 👈 Added ACTIVE member count
        },
        organization: {
          id: invitation.site.organization.id,
          name: invitation.site.organization.name,
          slug: invitation.site.organization.slug,
          logo: invitation.site.organization.logo,
        },
        inviter: invitation.inviter
          ? {
              name: invitation.inviter.name,
              email: invitation.inviter.email,
            }
          : null,
      },
      verification: {
        userEmail: user.email,
        emailMatches,
        canAccept:
          emailMatches && invitation.status === InvitationStatus.PENDING,
        userIsLoggedIn: true,
      },
      message: emailMatches
        ? 'Email matches. You can accept this invitation.'
        : `This invitation is for ${invitation.email}. Please log in with that email.`,
    };
  }

  async acceptInvitationByToken(token: string, userId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
      relations: ['site'],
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

    if (invitation.status === InvitationStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
        acceptedAt: invitation.invitationAcceptedAt,
      });
    }

    if (invitation.status === InvitationStatus.REJECTED) {
      throw new BadRequestException({
        message: 'This invitation was rejected',
        code: 'INVITATION_REJECTED',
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
        message: `This invitation is for ${invitation.email}`,
        code: 'EMAIL_MISMATCH',
        invitationEmail: invitation.email,
        userEmail: user.email,
      });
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
    };
  }

  async rejectInvitationByToken(token: string, userId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { invitationToken: token },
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

    if (invitation.status === InvitationStatus.ACTIVE) {
      throw new BadRequestException({
        message: 'Invitation has already been accepted',
        code: 'INVITATION_ALREADY_ACCEPTED',
      });
    }

    if (invitation.status === InvitationStatus.REJECTED) {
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

    return { message: 'Invitation rejected successfully' };
  }

  async getSiteMembers(userId: number, siteId: number) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canAccess = await this.canManageSite(userId, siteId);
    if (!canAccess) {
      throw new ForbiddenException('Access denied');
    }

    const members = await this.siteMemberRepository.find({
      where: { siteId },
      relations: ['user'],
    });

    return { members };
  }

  async updateMemberRole(
    userId: number,
    siteId: number,
    memberId: number,
    updateRoleDto: UpdateMemberRoleDto,
  ) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only site/organization admin can update roles',
      );
    }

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
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    const canManage = await this.canManageSite(userId, siteId);
    if (!canManage) {
      throw new ForbiddenException(
        'Only site/organization admin can update status',
      );
    }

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

    return {
      message: 'Member status updated successfully',
      member,
    };
  }

  async removeMember(userId: number, siteId: number, memberId: number) {
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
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

    await this.siteMemberRepository.remove(member);

    return { message: 'Member removed successfully' };
  }

  async acceptInvitation(userId: number, invitationId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { id: invitationId },
      relations: ['site'],
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.userId && invitation.userId !== userId) {
      throw new ForbiddenException('Cannot accept invitation for other users');
    }

    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    invitation.userId = userId;
    invitation.email = user.email;
    invitation.status = InvitationStatus.ACTIVE;
    invitation.invitationAcceptedAt = new Date();
    invitation.dateJoined = new Date();

    await this.siteMemberRepository.save(invitation);

    return {
      message: 'Invitation accepted successfully',
      invitation,
    };
  }

  async rejectInvitation(userId: number, invitationId: number) {
    const invitation = await this.siteMemberRepository.findOne({
      where: { id: invitationId },
    });

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    if (invitation.userId && invitation.userId !== userId) {
      throw new ForbiddenException('Cannot reject invitation for other users');
    }

    invitation.status = InvitationStatus.REJECTED;
    await this.siteMemberRepository.save(invitation);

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
      .getMany();

    return { sites };
  }
}
