import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { SeedService } from './seed.service';
import { SeedController } from './seed.controller';
import { User } from '../auth/entities/user.entity';
import { Organization } from '../organization/entities/organization.entity';
import { Site } from '../organization/entities/site.entity';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue } from '../asset/entities/asset-issue.entity';
import { Task } from '../people/entities/task.entity';
import { AssetDocument } from '../asset/entities/asset-document.entity';
import { AssetUpdate } from '../asset/entities/asset-update.entity';
import { AssetAuditLog } from '../asset/entities/asset-audit-log.entity';
import { PersonNote } from '../people/entities/person-note.entity';
import { PersonActivityLog } from '../people/entities/person-activity-log.entity';
import { Category } from '../global-attributes/entities/category.entity';
import { Location } from '../global-attributes/entities/location.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { Criticality } from '../global-attributes/entities/criticality.entity';
import { DefaultAttributesSeeder } from '../global-attributes/services/default-attributes.seeder';
import { SiteMember } from '../organization/entities/site-member.entity';
import { FixDefaultAssetStatesService } from './fix-default-asset-states';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [
    ConfigModule,
    CacheModule,
    TypeOrmModule.forFeature([
      User,
      Organization,
      Site,
      SiteMember,
      Asset,
      AssetIssue,
      Task,
      AssetDocument,
      AssetUpdate,
      AssetAuditLog,
      PersonNote,
      PersonActivityLog,
      Category,
      Location,
      Department,
      HealthStatus,
      ComplianceStatus,
      AssetState,
      Criticality,
    ]),
  ],
  controllers: [SeedController],
  providers: [
    SeedService,
    DefaultAttributesSeeder,
    FixDefaultAssetStatesService,
  ],
})
export class SeedModule {}
