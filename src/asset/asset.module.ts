import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssetController } from './asset.controller';
import { AssetService } from './asset.service';
import { Asset } from './entities/asset.entity';
import { AssetUpdate } from './entities/asset-update.entity';
import { AssetAuditLog } from './entities/asset-audit-log.entity';
import { AssetDocument } from './entities/asset-document.entity';
import { Site } from '../organization/entities/site.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { User } from '../auth/entities/user.entity';
import { Location } from '../global-attributes/entities/location.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';

import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { Criticality } from '../global-attributes/entities/criticality.entity';
import { Category } from '../global-attributes/entities/category.entity';
import { Department } from '../global-attributes/entities/department.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import { AssetIssue } from './entities/asset-issue.entity';
import { CacheModule } from '../cache/cache.module';
import { InsightModule } from '../insight/insight.module';
import { SharedModule } from '../shared/shared.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Asset,
      AssetUpdate,
      AssetAuditLog,
      AssetDocument,
      Site,
      SiteMember,
      User,
      Location,
      ComplianceStatus,
      HealthStatus,
      AssetState,
      Criticality,
      Category,
      Department,
      AssetIssue,
    ]),
    InsightModule,
    CacheModule,
    SharedModule,
  ],
  controllers: [AssetController],
  providers: [AssetService],
  exports: [AssetService],
})
export class AssetModule {}
