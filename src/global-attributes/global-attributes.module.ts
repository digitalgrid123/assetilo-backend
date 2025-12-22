// global-attributes.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Location } from './entities/location.entity';
import { ComplianceStatus } from './entities/compliance-status.entity';
import { AssetHealth } from './entities/asset-health.entity';
import { AssetState } from './entities/asset-state.entity';
import { Criticality } from './entities/criticality.entity';
import { Category } from './entities/category.entity';
import { Department } from './entities/department.entity';

import { User } from '../auth/entities/user.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { GlobalAttributesService } from './global-attributes.service';
import { GlobalAttributesController } from './global-attributes.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Location,
      ComplianceStatus,
      AssetHealth,
      AssetState,
      Criticality,
      Category,
      Department,
      Site,
      Organization,
      SiteMember,
      User,
    ]),
  ],
  providers: [GlobalAttributesService],
  controllers: [GlobalAttributesController],
})
export class GlobalAttributesModule {}
