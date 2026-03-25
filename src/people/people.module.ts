import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';
import { User } from '../auth/entities/user.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { Site } from '../organization/entities/site.entity';
import { Asset } from '../asset/entities/asset.entity';
import { Task } from './entities/task.entity';
import { PersonActivityLog } from './entities/person-activity-log.entity';
import { PersonNote } from './entities/person-note.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { PeoplePermissionsGuard } from './guards/people-permissions.guard';
import { CacheModule } from '../cache/cache.module';
import { SharedModule } from '../shared/shared.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      SiteMember,
      Site,
      Asset,
      Task,
      PersonActivityLog,
      PersonNote,
      Department,
    ]),
    CacheModule,
    SharedModule,
  ],
  controllers: [PeopleController],
  providers: [PeopleService, PeoplePermissionsGuard],
  exports: [PeopleService],
})
export class PeopleModule {}
