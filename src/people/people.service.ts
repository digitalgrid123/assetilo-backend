import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { createHash } from 'crypto';
import { User } from '../auth/entities/user.entity';
import {
  SiteMember,
  SiteMemberRole,
  InvitationStatus,
} from '../organization/entities/site-member.entity';
import { Site } from '../organization/entities/site.entity';
import { Asset } from '../asset/entities/asset.entity';
import { Task, TaskStatus } from './entities/task.entity';
import {
  PersonActivityLog,
  PersonActivityType,
} from './entities/person-activity-log.entity';
import { PersonNote } from './entities/person-note.entity';
import {
  PeopleFilterDto,
  PersonDetailsDto,
  PersonSummaryDto,
} from './dto/people.dto';
import { CreateTaskDto, UpdateTaskDto, TaskFilterDto } from './dto/task.dto';
import { Department } from '../global-attributes/entities/department.entity';
import {
  CreatePersonNoteDto,
  UpdatePersonNoteDto,
} from './dto/person-note.dto';
import { CacheService } from '../cache/cache.service';
import { PermissionService } from '../shared/services/permission.service';

const PEOPLE_CACHE_KEYS = {
  PEOPLE_LIST: (
    siteId: number,
    page?: number,
    limit?: number,
    filterHash?: string,
  ) =>
    `people:list:${siteId}:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  PERSON_DETAILS: (siteId: number, personId: number) =>
    `people:${personId}:site:${siteId}:details`,
  PERSON_ASSETS: (
    siteId: number,
    personId: number,
    page?: number,
    limit?: number,
    searchHash?: string,
  ) =>
    `people:${personId}:assets:${siteId}:${page || '*'}:${limit || '*'}:${searchHash || '*'}`,
  PERSON_TASKS: (
    siteId: number,
    personId: number,
    page?: number,
    limit?: number,
    filterHash?: string,
  ) =>
    `people:${personId}:tasks:${siteId}:${page || '*'}:${limit || '*'}:${filterHash || '*'}`,
  ACTIVITY_LOGS: (
    siteId: number,
    personId: number,
    page?: number,
    limit?: number,
  ) => `people:${personId}:activity:${siteId}:${page || '*'}:${limit || '*'}`,
  PERSON_NOTES: (
    siteId: number,
    personId: number,
    page?: number,
    limit?: number,
    searchHash?: string,
  ) =>
    `people:${personId}:notes:${siteId}:${page || '*'}:${limit || '*'}:${searchHash || '*'}`,
};

@Injectable()
export class PeopleService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(SiteMember)
    private siteMemberRepository: Repository<SiteMember>,
    @InjectRepository(Site)
    private siteRepository: Repository<Site>,
    @InjectRepository(Asset)
    private assetRepository: Repository<Asset>,
    @InjectRepository(Task)
    private taskRepository: Repository<Task>,
    @InjectRepository(PersonActivityLog)
    private activityLogRepository: Repository<PersonActivityLog>,
    @InjectRepository(PersonNote)
    private personNoteRepository: Repository<PersonNote>,
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    private cacheService: CacheService,
    private permissionService: PermissionService,
  ) {}

  private async invalidatePersonCaches(
    siteId: number,
    personId: number,
  ): Promise<void> {
    const promises = [
      this.cacheService.del(PEOPLE_CACHE_KEYS.PERSON_DETAILS(siteId, personId)),
      this.cacheService.delPattern(`people:${personId}:assets:${siteId}:*`),
      this.cacheService.delPattern(`people:${personId}:tasks:${siteId}:*`),
      this.cacheService.delPattern(`people:${personId}:activity:${siteId}:*`),
      this.cacheService.delPattern(`people:${personId}:notes:${siteId}:*`),
      this.cacheService.delPattern(`people:list:${siteId}:*`),
    ];
    await Promise.all(promises);
  }

  private generateFilterHash(filterObj: Record<string, any>): string {
    const filterStr = JSON.stringify(filterObj);
    return createHash('md5').update(filterStr).digest('hex');
  }

  private async canRead(userId: number, siteId: number): Promise<boolean> {
    await this.permissionService.checkUserRole(userId, siteId);
    return true;
  }

  async canCompleteTask(
    userId: number,
    siteId: number,
    taskId: number,
  ): Promise<boolean> {
    const role = await this.permissionService.checkUserRole(userId, siteId);

    if (
      role === SiteMemberRole.SUPERADMIN ||
      role === SiteMemberRole.SITE_ADMIN
    ) {
      return true;
    }

    if (role === SiteMemberRole.ASSET_OPERATOR) {
      const task = await this.taskRepository.findOne({
        where: { id: taskId, siteId },
      });

      return task?.assignedToId === userId;
    }

    return false;
  }

  private async getPersonLastActivity(
    memberUserId: number,
    siteId: number,
  ): Promise<Date | null> {
    const [activityLog, task, asset, note] = await Promise.all([
      this.activityLogRepository.findOne({
        where: { userId: memberUserId, siteId },
        order: { createdAt: 'DESC' },
      }),
      this.taskRepository.findOne({
        where: { assignedToId: memberUserId, siteId },
        order: { updatedAt: 'DESC' },
      }),
      this.assetRepository.findOne({
        where: { assignedToId: memberUserId, siteId },
        order: { updatedAt: 'DESC' },
      }),
      this.personNoteRepository.findOne({
        where: { createdBy: memberUserId, siteId },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const dates: Date[] = [];

    if (activityLog?.createdAt) dates.push(activityLog.createdAt);
    if (task?.updatedAt) dates.push(task.updatedAt);
    if (asset?.updatedAt) dates.push(asset.updatedAt);
    if (note?.createdAt) dates.push(note.createdAt);

    if (dates.length === 0) return null;

    return dates.reduce((latest, current) =>
      current > latest ? current : latest,
    );
  }

  async getPeopleList(
    siteId: number,
    userId: number,
    filterDto: PeopleFilterDto,
  ) {
    await this.canRead(userId, siteId);

    const page: number = filterDto.page;
    const limit: number = filterDto.limit;

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit, 100);

    const filterHash = this.generateFilterHash({
      search: filterDto.search,
      sortBy: filterDto.sortBy,
      sortOrder: filterDto.sortOrder,
    });
    const cacheKey = `people:list:${siteId}:${page}:${validLimit}:${filterHash}`;

    const cached = await this.cacheService.get<{
      message: string;
      people: PersonSummaryDto[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.siteMemberRepository
      .createQueryBuilder('member')
      .leftJoinAndSelect('member.user', 'user')
      .leftJoinAndSelect('member.department', 'department')
      .where('member.siteId = :siteId', { siteId })
      .andWhere('member.status = :status', { status: InvitationStatus.ACTIVE });

    if (filterDto.search && filterDto.search.trim()) {
      query = query.andWhere(
        '(LOWER(user.name) LIKE LOWER(:search) OR LOWER(user.email) LIKE LOWER(:search))',
        { search: `%${filterDto.search.trim()}%` },
      );
    }

    const sortByMap: Record<string, string> = {
      name: 'user.name',
      role: 'member.role',
      department: 'department.name',
      lastActive: 'member.updatedAt',
    };

    const orderByField = sortByMap[filterDto.sortBy || 'name'] || 'user.name';
    const sortOrder = filterDto.sortOrder || 'ASC';
    query = query.orderBy(orderByField, sortOrder);

    const [members, total] = await query
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const userIds = members
      .map((member) => member.userId)
      .filter((id): id is number => typeof id === 'number');

    const [assetCountsMap, taskCountsMap, lastActivityEntries] =
      await Promise.all([
        this.getAssetCountsForUsers(siteId, userIds),
        this.getTaskCountsForUsers(siteId, userIds),
        Promise.all(
          userIds.map(
            async (memberUserId) =>
              [
                memberUserId,
                await this.getPersonLastActivity(memberUserId, siteId),
              ] as const,
          ),
        ),
      ]);

    const lastActivityMap = new Map<number, Date | null>(lastActivityEntries);

    const summaries: PersonSummaryDto[] = members.map((member) => {
      const memberUserId = member.userId;

      const assetCounts =
        typeof memberUserId === 'number'
          ? (assetCountsMap.get(memberUserId) ?? {
              assigned: 0,
              maintained: 0,
            })
          : { assigned: 0, maintained: 0 };

      const taskCounts =
        typeof memberUserId === 'number'
          ? (taskCountsMap.get(memberUserId) ?? {
              open: 0,
              overdue: 0,
            })
          : { open: 0, overdue: 0 };

      const lastActivity =
        typeof memberUserId === 'number'
          ? (lastActivityMap.get(memberUserId) ?? null)
          : null;

      const userName = member.user?.name || 'Unknown';
      const userEmail = member.user?.email || '';
      const deptName = member.department?.name || 'Unassigned';

      return {
        id: memberUserId ?? 0,
        name: userName,
        email: userEmail,
        role: member.role,
        department: deptName,
        assetAssignedCount: assetCounts.assigned,
        maintainedAssetCount: assetCounts.maintained,
        openTaskCount: taskCounts.open,
        overdueTaskCount: taskCounts.overdue,
        lastActivity,
      };
    });

    if (filterDto.sortBy === 'lastActive') {
      summaries.sort((a, b) => {
        const dateA = a.lastActivity ? new Date(a.lastActivity).getTime() : 0;
        const dateB = b.lastActivity ? new Date(b.lastActivity).getTime() : 0;
        return filterDto.sortOrder === 'ASC' ? dateA - dateB : dateB - dateA;
      });
    }

    const totalPages = Math.ceil(total / validLimit);

    const response = {
      message: `Found ${total} people`,
      people: summaries,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  private async getAssetCountsForUsers(
    siteId: number,
    userIds: number[],
  ): Promise<Map<number, { assigned: number; maintained: number }>> {
    if (userIds.length === 0) {
      return new Map();
    }

    const assignedRows = await this.assetRepository
      .createQueryBuilder('asset')
      .select('asset.assignedToId', 'userId')
      .addSelect('COUNT(asset.id)', 'cnt')
      .where('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true })
      .andWhere('asset.assignedToId IN (:...userIds)', { userIds })
      .groupBy('asset.assignedToId')
      .getRawMany<{ userId: number; cnt: string }>();

    const maintainedRows = await this.assetRepository
      .createQueryBuilder('asset')
      .select('asset.maintainedById', 'userId')
      .addSelect('COUNT(asset.id)', 'cnt')
      .where('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true })
      .andWhere('asset.maintainedById IN (:...userIds)', { userIds })
      .groupBy('asset.maintainedById')
      .getRawMany<{ userId: number; cnt: string }>();

    const map = new Map<number, { assigned: number; maintained: number }>();

    for (const row of assignedRows) {
      const userId = Number(row.userId);
      const existing = map.get(userId) ?? { assigned: 0, maintained: 0 };
      existing.assigned += parseInt(row.cnt, 10);
      map.set(userId, existing);
    }

    for (const row of maintainedRows) {
      const userId = Number(row.userId);
      const existing = map.get(userId) ?? { assigned: 0, maintained: 0 };
      existing.maintained += parseInt(row.cnt, 10);
      map.set(userId, existing);
    }

    return map;
  }

  private async getTaskCountsForUsers(
    siteId: number,
    userIds: number[],
  ): Promise<Map<number, { open: number; overdue: number }>> {
    if (userIds.length === 0) {
      return new Map();
    }

    const openRows = await this.taskRepository
      .createQueryBuilder('task')
      .select('task.assignedToId', 'userId')
      .addSelect('COUNT(task.id)', 'cnt')
      .where('task.siteId = :siteId', { siteId })
      .andWhere('task.assignedToId IN (:...userIds)', { userIds })
      .andWhere('task.status IN (:...statuses)', {
        statuses: [TaskStatus.SCHEDULED, TaskStatus.IN_PROGRESS],
      })
      .groupBy('task.assignedToId')
      .getRawMany<{ userId: number; cnt: string }>();

    const overdueRows = await this.taskRepository
      .createQueryBuilder('task')
      .select('task.assignedToId', 'userId')
      .addSelect('COUNT(task.id)', 'cnt')
      .where('task.siteId = :siteId', { siteId })
      .andWhere('task.assignedToId IN (:...userIds)', { userIds })
      .andWhere('task.status = :status', { status: TaskStatus.OVERDUE })
      .groupBy('task.assignedToId')
      .getRawMany<{ userId: number; cnt: string }>();

    const map = new Map<number, { open: number; overdue: number }>();

    for (const row of openRows) {
      const userId = Number(row.userId);
      const existing = map.get(userId) ?? { open: 0, overdue: 0 };
      existing.open += parseInt(row.cnt, 10);
      map.set(userId, existing);
    }

    for (const row of overdueRows) {
      const userId = Number(row.userId);
      const existing = map.get(userId) ?? { open: 0, overdue: 0 };
      existing.overdue += parseInt(row.cnt, 10);
      map.set(userId, existing);
    }

    return map;
  }

  private async getPersonLastFiveActivities(
    memberUserId: number,
    siteId: number,
  ): Promise<
    Array<{
      date: Date;
      type: string;
      description: string;
      oldValue: string | null;
      newValue: string | null;
      source: string;
    }>
  > {
    const activities: Array<{
      date: Date;
      type: string;
      description: string;
      oldValue: string | null;
      newValue: string | null;
      source: string;
    }> = [];

    const activityLogs = await this.activityLogRepository.find({
      where: { userId: memberUserId, siteId },
      order: { createdAt: 'DESC' },
      take: 5,
    });

    activities.push(
      ...activityLogs.map((log) => ({
        date: log.createdAt,
        type: log.actionType,
        description: log.description || 'Activity logged',
        oldValue: log.oldValue,
        newValue: log.newValue,
        source: 'activity_log',
      })),
    );

    const tasks = await this.taskRepository.find({
      where: { assignedToId: memberUserId, siteId },
      order: { updatedAt: 'DESC' },
      take: 5,
    });

    activities.push(
      ...tasks.map((task) => ({
        date: task.updatedAt,
        type: 'TASK_UPDATED',
        description: `Task "${task.name}" updated - Status: ${task.status}`,
        oldValue: null,
        newValue: task.status,
        source: 'task',
      })),
    );

    const assets = await this.assetRepository.find({
      where: { assignedToId: memberUserId, siteId },
      order: { updatedAt: 'DESC' },
      take: 5,
    });

    activities.push(
      ...assets.map((asset) => ({
        date: asset.updatedAt,
        type: 'ASSET_ASSIGNED',
        description: `Asset "${asset.name}" (${asset.assetTagId || 'N/A'}) assigned`,
        oldValue: null,
        newValue: asset.id.toString(),
        source: 'asset',
      })),
    );

    const notes = await this.personNoteRepository.find({
      where: { createdBy: memberUserId, siteId },
      order: { createdAt: 'DESC' },
      take: 5,
    });

    activities.push(
      ...notes.map((note) => ({
        date: note.createdAt,
        type: 'NOTE_CREATED',
        description: `Note "${note.title}" created`,
        oldValue: null,
        newValue: note.content.substring(0, 100),
        source: 'note',
      })),
    );

    return activities
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 5);
  }

  async getPersonDetails(
    siteId: number,
    personId: number,
    userId: number,
  ): Promise<
    PersonDetailsDto & {
      lastActivities: Array<{
        date: Date;
        type: string;
        description: string;
        oldValue: string | null;
        newValue: string | null;
        source: string;
      }>;
    }
  > {
    await this.canRead(userId, siteId);

    const cacheKey = PEOPLE_CACHE_KEYS.PERSON_DETAILS(siteId, personId);
    const cached = await this.cacheService.get<
      PersonDetailsDto & {
        lastActivities: Array<{
          date: Date;
          type: string;
          description: string;
          oldValue: string | null;
          newValue: string | null;
          source: string;
        }>;
      }
    >(cacheKey);
    if (cached) {
      return cached;
    }

    const member = await this.siteMemberRepository.findOne({
      where: {
        userId: personId,
        siteId,
        status: InvitationStatus.ACTIVE,
      },
      relations: ['user', 'department'],
    });

    if (!member) {
      throw new NotFoundException('Person not found in this site');
    }

    if (!member.user) {
      throw new NotFoundException('User data not found for this member');
    }

    const [
      assignedCount,
      maintainedCount,
      openTaskCount,
      overdueTaskCount,
      lastActivities,
    ] = await Promise.all([
      this.assetRepository.count({
        where: { assignedToId: personId, siteId },
      }),
      this.assetRepository.count({
        where: { maintainedById: personId, siteId },
      }),
      this.taskRepository.count({
        where: {
          assignedToId: personId,
          siteId,
          status: In([TaskStatus.SCHEDULED, TaskStatus.IN_PROGRESS]),
        },
      }),
      this.taskRepository.count({
        where: {
          assignedToId: personId,
          siteId,
          status: TaskStatus.OVERDUE,
        },
      }),
      this.getPersonLastFiveActivities(personId, siteId),
    ]);

    const lastActivity =
      lastActivities.length > 0 ? lastActivities[0].date : null;

    const response: PersonDetailsDto & {
      lastActivities: Array<{
        date: Date;
        type: string;
        description: string;
        oldValue: string | null;
        newValue: string | null;
        source: string;
      }>;
    } = {
      id: member.userId || 0,
      name: member.user.name || 'Unknown',
      email: member.user.email,
      profilePicture: member.user.profilePicture,
      role: member.role,
      department: {
        id: member.department?.id || 0,
        name: member.department?.name || 'Unassigned',
      },
      assetAssignedCount: assignedCount,
      maintainedAssetCount: maintainedCount,
      openTaskCount: openTaskCount,
      overdueTaskCount: overdueTaskCount,
      lastActivity: lastActivity,
      lastActivities: lastActivities,
    };

    await this.cacheService.set(cacheKey, response, 600);

    return response;
  }

  async getPersonAssets(
    siteId: number,
    personId: number,
    userId: number,
    page?: number,
    limit?: number,
    search?: string,
    fields?: string,
  ): Promise<{
    message: string;
    assets: Asset[] | Record<string, unknown>[];
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  }> {
    const role = await this.permissionService.checkUserRole(userId, siteId);

    // General users can only see their own assigned assets
    if (role === SiteMemberRole.GENERAL_USER && personId !== userId) {
      throw new ForbiddenException(
        'General users can only view their own assigned assets',
      );
    }

    const isPaginated = page !== undefined || limit !== undefined;

    if (isPaginated && page && page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const selectedFields = fields
      ? fields.split(',').map((f) => f.trim().toLowerCase())
      : null;

    let query = this.assetRepository
      .createQueryBuilder('asset')
      .leftJoinAndSelect('asset.assignedTo', 'assignedTo')
      .leftJoinAndSelect('asset.department', 'department')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .leftJoinAndSelect('asset.category', 'category')
      .leftJoinAndSelect('asset.assetState', 'assetState')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .where('asset.assignedToId = :personId', { personId })
      .andWhere('asset.siteId = :siteId', { siteId })
      .andWhere('asset.isActive = :isActive', { isActive: true });

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(asset.name) LIKE LOWER(:search) OR LOWER(asset.assetTagId) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    query = query.orderBy('asset.createdAt', 'DESC');

    let assets: Asset[];
    let total: number;

    if (isPaginated) {
      const currentPage = page || 1;
      const validLimit = Math.min(limit || 10, 100);
      const skip = (currentPage - 1) * validLimit;

      const searchHash = search
        ? createHash('md5').update(search).digest('hex')
        : 'none';
      const cacheKey = `people:${personId}:assets:${siteId}:${currentPage}:${validLimit}:${searchHash}`;

      const cached = await this.cacheService.get<{
        message: string;
        assets: Asset[] | Record<string, unknown>[];
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          hasNextPage: boolean;
          hasPreviousPage: boolean;
        };
      }>(cacheKey);
      if (cached) {
        return cached;
      }

      [assets, total] = await query
        .skip(skip)
        .take(validLimit)
        .getManyAndCount();

      const totalPages = Math.ceil(total / validLimit);

      const response = {
        message: `Found ${total} asset(s) assigned to person`,
        assets: selectedFields
          ? this.filterFields(assets, selectedFields)
          : assets,
        pagination: {
          page: currentPage,
          limit: validLimit,
          total,
          totalPages,
          hasNextPage: currentPage < totalPages,
          hasPreviousPage: currentPage > 1,
        },
      };

      await this.cacheService.set(cacheKey, response, 300);

      return response;
    }

    assets = await query.getMany();

    return {
      message: `Found ${assets.length} asset(s) assigned to person`,
      assets: selectedFields
        ? this.filterFields(assets, selectedFields)
        : assets,
    };
  }

  private filterFields(
    assets: Asset[],
    selectedFields: string[],
  ): Record<string, unknown>[] {
    return assets.map((asset) => {
      const filtered: Record<string, unknown> = {};
      selectedFields.forEach((field) => {
        if (field in asset) {
          filtered[field] = asset[field as keyof Asset];
        }
      });
      return filtered;
    });
  }

  async getPersonTasks(
    siteId: number,
    personId: number,
    userId: number,
    filterDto: TaskFilterDto,
  ) {
    await this.canRead(userId, siteId);

    const page = filterDto.page || 1;
    const limit = filterDto.limit || 10;

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit, 100);

    const filterHash = this.generateFilterHash({
      status: filterDto.status,
      priority: filterDto.priority,
      search: filterDto.search,
    });
    const cacheKey = `people:${personId}:tasks:${siteId}:${page}:${validLimit}:${filterHash}`;

    const cached = await this.cacheService.get<{
      message: string;
      tasks: Task[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.taskRepository
      .createQueryBuilder('task')
      .leftJoinAndSelect('task.asset', 'asset')
      .leftJoinAndSelect('task.assignedTo', 'assignedTo')
      .leftJoinAndSelect('asset.department', 'department')
      .leftJoinAndSelect('asset.location', 'location')
      .leftJoinAndSelect('asset.healthStatus', 'healthStatus')
      .leftJoinAndSelect('asset.criticality', 'criticality')
      .leftJoinAndSelect('asset.complianceStatus', 'complianceStatus')
      .where('task.siteId = :siteId', { siteId })
      .andWhere('task.assignedToId = :personId', { personId });

    if (filterDto.status) {
      query = query.andWhere('task.status = :status', {
        status: filterDto.status,
      });
    }

    if (filterDto.priority) {
      query = query.andWhere('task.priority = :priority', {
        priority: filterDto.priority,
      });
    }

    if (filterDto.search && filterDto.search.trim()) {
      query = query.andWhere('LOWER(task.name) LIKE LOWER(:search)', {
        search: `%${filterDto.search.trim()}%`,
      });
    }

    const [tasks, total] = await query
      .orderBy('task.createdAt', 'DESC')
      .addOrderBy('task.dueDate', 'ASC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response = {
      message: `Found ${total} task(s) for person`,
      tasks: tasks,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async createTask(
    siteId: number,
    userId: number,
    createTaskDto: CreateTaskDto,
  ) {
    await this.canRead(userId, siteId);

    const asset = await this.assetRepository.findOne({
      where: { id: createTaskDto.assetId, siteId },
    });

    if (!asset) {
      throw new NotFoundException('Asset not found');
    }

    const assignedTo = await this.siteMemberRepository.findOne({
      where: {
        userId: createTaskDto.assignedToId,
        siteId,
        status: InvitationStatus.ACTIVE,
      },
    });

    if (!assignedTo) {
      throw new NotFoundException('Assigned user not found in this site');
    }

    const task = this.taskRepository.create({
      ...createTaskDto,
      siteId,
      createdBy: userId,
    });

    const savedTask = await this.taskRepository.save(task);

    await this.logActivity(
      siteId,
      createTaskDto.assignedToId,
      PersonActivityType.TASK_CREATED,
      `Task "${createTaskDto.name}" created`,
      undefined,
      undefined,
      userId,
    );

    await this.invalidatePersonCaches(siteId, createTaskDto.assignedToId);

    return savedTask;
  }

  async updateTask(
    siteId: number,
    taskId: number,
    userId: number,
    updateTaskDto: UpdateTaskDto,
  ) {
    await this.canRead(userId, siteId);

    const task = await this.taskRepository.findOne({
      where: { id: taskId, siteId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    Object.assign(task, updateTaskDto);
    const updatedTask = await this.taskRepository.save(task);

    if (task.assignedToId) {
      await this.logActivity(
        siteId,
        task.assignedToId,
        PersonActivityType.TASK_CREATED,
        `Task "${task.name}" updated`,
        undefined,
        undefined,
        userId,
      );

      await this.invalidatePersonCaches(siteId, task.assignedToId);
    }

    return updatedTask;
  }

  async completeTask(siteId: number, taskId: number, userId: number) {
    await this.canRead(userId, siteId);

    const canComplete = await this.canCompleteTask(userId, siteId, taskId);
    if (!canComplete) {
      throw new ForbiddenException(
        'You do not have permission to complete this task',
      );
    }

    const task = await this.taskRepository.findOne({
      where: { id: taskId, siteId },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    task.status = TaskStatus.COMPLETED;
    task.completedAt = new Date();
    const updatedTask = await this.taskRepository.save(task);

    if (task.assignedToId) {
      await this.logActivity(
        siteId,
        task.assignedToId,
        PersonActivityType.TASK_COMPLETED,
        `Task "${task.name}" completed`,
        undefined,
        undefined,
        userId,
      );

      await this.invalidatePersonCaches(siteId, task.assignedToId);
    }

    return updatedTask;
  }

  async getActivityLogs(
    siteId: number,
    personId: number,
    userId: number,
    page: number = 1,
    limit: number = 10,
  ) {
    await this.canRead(userId, siteId);

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    const cacheKey = `people:${personId}:activity:${siteId}:${page}:${validLimit}`;

    const cached = await this.cacheService.get<{
      message: string;
      logs: PersonActivityLog[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    const query = this.activityLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'user')
      .leftJoinAndSelect('log.performer', 'performer')
      .where('log.userId = :personId', { personId })
      .andWhere('log.siteId = :siteId', { siteId });

    const [logs, total] = await query
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response = {
      message: `Found ${total} activity log(s)`,
      logs: logs,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async getPersonNotes(
    siteId: number,
    personId: number,
    userId: number,
    page: number = 1,
    limit: number = 10,
    search?: string,
  ) {
    await this.canRead(userId, siteId);

    if (page < 1) {
      throw new BadRequestException('Page must be greater than 0');
    }

    const validLimit = Math.min(limit || 10, 100);

    const searchHash = search
      ? createHash('md5').update(search).digest('hex')
      : 'none';
    const cacheKey = `people:${personId}:notes:${siteId}:${page}:${validLimit}:${searchHash}`;

    const cached = await this.cacheService.get<{
      message: string;
      notes: PersonNote[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(cacheKey);
    if (cached) {
      return cached;
    }

    const skip = (page - 1) * validLimit;

    let query = this.personNoteRepository
      .createQueryBuilder('note')
      .leftJoinAndSelect('note.creator', 'creator')
      .where('note.userId = :personId', { personId })
      .andWhere('note.siteId = :siteId', { siteId });

    if (search && search.trim()) {
      query = query.andWhere(
        '(LOWER(note.title) LIKE LOWER(:search) OR LOWER(note.content) LIKE LOWER(:search))',
        { search: `%${search.trim()}%` },
      );
    }

    const [notes, total] = await query
      .orderBy('note.createdAt', 'DESC')
      .skip(skip)
      .take(validLimit)
      .getManyAndCount();

    const totalPages = Math.ceil(total / validLimit);

    const response = {
      message: `Found ${total} note(s)`,
      notes: notes,
      pagination: {
        page,
        limit: validLimit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };

    await this.cacheService.set(cacheKey, response, 300);

    return response;
  }

  async createPersonNote(
    siteId: number,
    personId: number,
    userId: number,
    createNoteDto: CreatePersonNoteDto,
  ) {
    await this.canRead(userId, siteId);

    const note = this.personNoteRepository.create({
      ...createNoteDto,
      userId: personId,
      siteId,
      createdBy: userId,
    });

    const savedNote = await this.personNoteRepository.save(note);

    await this.logActivity(
      siteId,
      personId,
      PersonActivityType.NOTE_ADDED,
      `Note "${createNoteDto.title}" added`,
      undefined,
      undefined,
      userId,
    );

    await this.invalidatePersonCaches(siteId, personId);

    return savedNote;
  }

  async updatePersonNote(
    siteId: number,
    noteId: number,
    userId: number,
    updateNoteDto: UpdatePersonNoteDto,
  ) {
    await this.canRead(userId, siteId);

    const note = await this.personNoteRepository.findOne({
      where: { id: noteId, siteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    Object.assign(note, updateNoteDto);
    const updatedNote = await this.personNoteRepository.save(note);

    await this.logActivity(
      siteId,
      note.userId,
      PersonActivityType.NOTE_UPDATED,
      `Note "${updateNoteDto.title || note.title}" updated`,
      undefined,
      undefined,
      userId,
    );

    await this.invalidatePersonCaches(siteId, note.userId);

    return updatedNote;
  }

  async deletePersonNote(siteId: number, noteId: number, userId: number) {
    await this.canRead(userId, siteId);

    const note = await this.personNoteRepository.findOne({
      where: { id: noteId, siteId },
    });

    if (!note) {
      throw new NotFoundException('Note not found');
    }

    await this.personNoteRepository.remove(note);

    await this.logActivity(
      siteId,
      note.userId,
      PersonActivityType.NOTE_UPDATED,
      `Note removed`,
      undefined,
      undefined,
      userId,
    );

    await this.invalidatePersonCaches(siteId, note.userId);
  }

  async logActivity(
    siteId: number,
    userId: number,
    actionType: PersonActivityType,
    description?: string,
    oldValue?: string,
    newValue?: string,
    performedBy?: number,
  ) {
    const activityLog = new PersonActivityLog();
    activityLog.userId = userId;
    activityLog.siteId = siteId;
    activityLog.actionType = actionType;
    activityLog.description = description || null;
    activityLog.oldValue = oldValue || null;
    activityLog.newValue = newValue || null;
    activityLog.performedBy = performedBy;

    return await this.activityLogRepository.save(activityLog);
  }
}
