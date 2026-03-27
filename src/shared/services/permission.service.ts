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

  private siteOrgCacheKey(siteId: number): string {
    return `site:${siteId}:with-org`;
  }

  private static readonly SITE_ORG_CACHE_TTL = 300;

  private static readonly ROLE_CACHE_TTL =
    process.env.NODE_ENV === 'production' ? 60 : 300;

  async getSiteWithOrg(siteId: number): Promise<Site> {
    const cacheKey = this.siteOrgCacheKey(siteId);
    const cached = await this.cacheService.get<Site>(cacheKey);
    if (cached) return cached;

    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new NotFoundException('Site not found');
    }

    await this.cacheService.set(
      cacheKey,
      site,
      PermissionService.SITE_ORG_CACHE_TTL,
    );
    return site;
  }

  async checkUserRole(userId: number, siteId: number): Promise<SiteMemberRole> {
    const cacheKey = this.userRoleCacheKey(userId, siteId);

    const cached = await this.cacheService.get<SiteMemberRole>(cacheKey);
    if (cached) return cached;

    const site = await this.getSiteWithOrg(siteId);

    if (site.organization.createdBy === userId) {
      await this.cacheService.set(
        cacheKey,
        SiteMemberRole.SUPERADMIN,
        PermissionService.ROLE_CACHE_TTL,
      );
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

    await this.cacheService.set(
      cacheKey,
      member.role,
      PermissionService.ROLE_CACHE_TTL,
    );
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
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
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

  async isOperatorOrAbove(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [
      SiteMemberRole.SUPERADMIN,
      SiteMemberRole.SITE_ADMIN,
      SiteMemberRole.ASSET_OPERATOR,
    ].includes(role);
  }

  async canManageSite(userId: number, siteId: number): Promise<boolean> {
    const role = await this.checkUserRole(userId, siteId);
    return [SiteMemberRole.SUPERADMIN, SiteMemberRole.SITE_ADMIN].includes(
      role,
    );
  }

  async invalidateUserRoleCache(userId: number, siteId: number): Promise<void> {
    await this.cacheService.del(this.userRoleCacheKey(userId, siteId));
  }

  async invalidateSiteCache(siteId: number): Promise<void> {
    await this.cacheService.del(this.siteOrgCacheKey(siteId));
  }
}
