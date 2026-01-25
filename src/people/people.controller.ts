import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';
import { PeopleService } from './people.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PeopleFilterDto } from './dto/people.dto';
import { CreateTaskDto, UpdateTaskDto, TaskFilterDto } from './dto/task.dto';
import {
  CreatePersonNoteDto,
  UpdatePersonNoteDto,
} from './dto/person-note.dto';
import {
  PeoplePermissionsGuard,
  Permissions,
  PeoplePermission,
} from './guards/people-permissions.guard';
import { SiteMemberRole } from '../organization/entities/site-member.entity';

interface AuthRequest {
  user: {
    sub?: number;
    id?: number;
  };
  userRole?: SiteMemberRole;
}

@Controller('organizations/:organizationId/sites/:siteId/people')
@UseGuards(JwtAuthGuard, PeoplePermissionsGuard)
export class PeopleController {
  constructor(private readonly peopleService: PeopleService) {}

  private getUserId(req: AuthRequest): number {
    const userId = req.user?.sub || req.user?.id;
    if (!userId || typeof userId !== 'number') {
      throw new BadRequestException('User ID not found in JWT token');
    }
    return userId;
  }

  @Get()
  @Permissions(PeoplePermission.VIEW_PEOPLE)
  async getPeopleList(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Query() filterDto: PeopleFilterDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.getPeopleList(siteId, userId, filterDto);
  }

  @Get(':personId')
  @Permissions(PeoplePermission.VIEW_PERSON_DETAILS)
  async getPersonDetails(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.getPersonDetails(siteId, personId, userId);
  }

  @Get(':personId/assets')
  @Permissions(PeoplePermission.VIEW_ASSETS)
  async getPersonAssets(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('fields') fields?: string,
  ) {
    const userId = this.getUserId(req);
    const fieldArray = fields ? fields.split(',') : undefined;
    return await this.peopleService.getPersonAssets(
      siteId,
      personId,
      userId,
      page,
      limit,
      search,
      fieldArray,
    );
  }

  @Get(':personId/tasks')
  @Permissions(PeoplePermission.VIEW_PERSON_DETAILS)
  async getPersonTasks(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Query() filterDto: TaskFilterDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.getPersonTasks(
      siteId,
      personId,
      userId,
      filterDto,
    );
  }

  @Post(':personId/tasks')
  @Permissions(PeoplePermission.MANAGE_TASKS)
  async createTask(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Body() createTaskDto: CreateTaskDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.createTask(siteId, userId, createTaskDto);
  }

  @Put(':personId/tasks/:taskId')
  @Permissions(PeoplePermission.MANAGE_TASKS)
  async updateTask(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() updateTaskDto: UpdateTaskDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.updateTask(
      siteId,
      taskId,
      userId,
      updateTaskDto,
    );
  }

  @Post(':personId/tasks/:taskId/complete')
  @Permissions(PeoplePermission.COMPLETE_TASKS)
  async completeTask(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Param('taskId', ParseIntPipe) taskId: number,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.completeTask(siteId, taskId, userId);
  }

  @Get(':personId/activity-logs')
  @Permissions(PeoplePermission.VIEW_ACTIVITY_LOGS)
  async getActivityLogs(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.getActivityLogs(
      siteId,
      personId,
      userId,
      page || 1,
      limit || 10,
    );
  }

  @Get(':personId/notes')
  @Permissions(PeoplePermission.VIEW_PERSON_DETAILS)
  async getPersonNotes(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.getPersonNotes(
      siteId,
      personId,
      userId,
      page || 1,
      limit || 10,
      search,
    );
  }

  @Post(':personId/notes')
  @Permissions(PeoplePermission.MANAGE_NOTES)
  async createPersonNote(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Body() createNoteDto: CreatePersonNoteDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.createPersonNote(
      siteId,
      personId,
      userId,
      createNoteDto,
    );
  }

  @Put(':personId/notes/:noteId')
  @Permissions(PeoplePermission.MANAGE_NOTES)
  async updatePersonNote(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Param('noteId', ParseIntPipe) noteId: number,
    @Body() updateNoteDto: UpdatePersonNoteDto,
  ) {
    const userId = this.getUserId(req);
    return await this.peopleService.updatePersonNote(
      siteId,
      noteId,
      userId,
      updateNoteDto,
    );
  }

  @Delete(':personId/notes/:noteId')
  @Permissions(PeoplePermission.MANAGE_NOTES)
  async deletePersonNote(
    @Request() req: AuthRequest,
    @Param('siteId', ParseIntPipe) siteId: number,
    @Param('personId', ParseIntPipe) personId: number,
    @Param('noteId', ParseIntPipe) noteId: number,
  ) {
    const userId = this.getUserId(req);
    await this.peopleService.deletePersonNote(siteId, noteId, userId);
    return { message: 'Note deleted successfully' };
  }
}
