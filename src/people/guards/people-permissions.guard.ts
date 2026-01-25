import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../../organization/entities/site-member.entity';
import { Site } from '../../organization/entities/site.entity';

// Type definition for authenticated request
interface AuthenticatedRequest {
  user: {
    sub?: number;
    id?: number;
  };
  params: {
    siteId: string;
  };
  userRole?: SiteMemberRole;
}

export enum PeoplePermission {
  VIEW_PEOPLE = 'view_people',
  VIEW_PERSON_DETAILS = 'view_person_details',
  MANAGE_TASKS = 'manage_tasks',
  COMPLETE_TASKS = 'complete_tasks',
  VIEW_ACTIVITY_LOGS = 'view_activity_logs',
  MANAGE_NOTES = 'manage_notes',
  VIEW_ASSETS = 'view_assets',
}

export const PERMISSIONS_KEY = 'permissions';
export const Permissions = (...permissions: PeoplePermission[]) =>
  Reflect.metadata(PERMISSIONS_KEY, permissions);

// Role-based permission matrix
const ROLE_PERMISSIONS: Record<SiteMemberRole, PeoplePermission[]> = {
  [SiteMemberRole.SUPERADMIN]: [
    PeoplePermission.VIEW_PEOPLE,
    PeoplePermission.VIEW_PERSON_DETAILS,
    PeoplePermission.MANAGE_TASKS,
    PeoplePermission.COMPLETE_TASKS,
    PeoplePermission.VIEW_ACTIVITY_LOGS,
    PeoplePermission.MANAGE_NOTES,
    PeoplePermission.VIEW_ASSETS,
  ],
  [SiteMemberRole.SITE_ADMIN]: [
    PeoplePermission.VIEW_PEOPLE,
    PeoplePermission.VIEW_PERSON_DETAILS,
    PeoplePermission.MANAGE_TASKS,
    PeoplePermission.COMPLETE_TASKS,
    PeoplePermission.VIEW_ACTIVITY_LOGS,
    PeoplePermission.MANAGE_NOTES,
    PeoplePermission.VIEW_ASSETS,
  ],
  [SiteMemberRole.ASSET_OPERATOR]: [
    PeoplePermission.VIEW_PEOPLE,
    PeoplePermission.VIEW_PERSON_DETAILS,
    PeoplePermission.COMPLETE_TASKS, // Can complete tasks assigned to them
    PeoplePermission.VIEW_ACTIVITY_LOGS,
    PeoplePermission.VIEW_ASSETS,
  ],
  [SiteMemberRole.GENERAL_USER]: [PeoplePermission.VIEW_PEOPLE],
};

@Injectable()
export class PeoplePermissionsGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<
      PeoplePermission[]
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    if (!requiredPermissions) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.user?.sub || request.user?.id;
    const siteId = parseInt(request.params.siteId, 10);

    if (!userId || !siteId) {
      throw new ForbiddenException('Invalid user or site');
    }

    // Check if user is organization owner (SUPERADMIN)
    const site = await this.siteRepository.findOne({
      where: { id: siteId },
      relations: ['organization'],
    });

    if (!site) {
      throw new ForbiddenException('Site not found');
    }

    let userRole: SiteMemberRole;

    if (site.organization.createdBy === userId) {
      userRole = SiteMemberRole.SUPERADMIN;
    } else {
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

      userRole = member.role;
    }

    // Get permissions for user's role
    const userPermissions = ROLE_PERMISSIONS[userRole] || [];

    // Check if user has all required permissions
    const hasPermission = requiredPermissions.every((permission) =>
      userPermissions.includes(permission),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Insufficient permissions. Required: ${requiredPermissions.join(', ')}`,
      );
    }

    // Store user role in request for further use
    request.userRole = userRole;

    return true;
  }
}
