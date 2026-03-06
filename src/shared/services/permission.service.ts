import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Site } from '../../organization/entities/site.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../../organization/entities/site-member.entity';
import { CacheService } from '../../cache/cache.service';

@Injectable()
export class PermissionService {
  constructor(
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    private cacheService: CacheService,
  ) {}

  private userRoleCacheKey(userId: number, siteId: number): string {
    return `user:${userId}:site:${siteId}:role`;
  }

  async getSiteWithOrg(siteId: number): Promise<Site> {
    const cacheKey = `site:${siteId}:with-org`;
    const cached = await this.cacheService.get<Site>(cacheKey);
    if (cached) return cached;

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    await this.cacheService.set(cacheKey, site, 3600);
    return site;
  }

  async checkUserRole(userId: number, siteId: number): Promise<SiteMemberRole> {
    const cacheKey = this.userRoleCacheKey(userId, siteId);

    const cached = await this.cacheService.get<SiteMemberRole>(cacheKey);
    if (cached) return cached;

    const site = await this.getSiteWithOrg(siteId);

    if (site.organization.createdBy === userId) {
      await this.cacheService.set(cacheKey, SiteMemberRole.SUPERADMIN, 300);
      return SiteMemberRole.SUPERADMIN;
    }

    const member = await this.siteMemberRepository.findOne({
      where: {
        siteId,
        userId,
        status: InvitationStatus.ACTIVE,
      },
    });

    if (!member) {
      throw new ForbiddenException('User is not a member of this site');
    }

    await this.cacheService.set(cacheKey, member.role, 300);
    return member.role;
  }

  async canCreate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  async canUpdate(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  async canDelete(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [SiteMemberRole.SUPERADMIN, SiteMemberRole.SITE_ADMIN].includes(
      role,
    );
  }

  async canRead(userId: number, siteId: number): Promise<boolean> {
    await this.checkUserRole(userId, siteId);
    return true;
  }

  async isAdminOrAbove(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [SiteMemberRole.SUPERADMIN, SiteMemberRole.SITE_ADMIN].includes(
      role,
    );
  }

  async invalidateUserRoleCache(userId: number, siteId: number): Promise<void> {
    await this.cacheService.del(this.userRoleCacheKey(userId, siteId));
  }
}
