import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GlobalAttributesService } from './global-attributes.service';
import { GlobalAttributesController } from './global-attributes.controller';
import { Location } from './entities/location.entity';
import { ComplianceStatus } from './entities/compliance-status.entity';
import { AssetState } from './entities/asset-state.entity';
import { Criticality } from './entities/criticality.entity';
import { Category } from './entities/category.entity';
import { Department } from './entities/department.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { DefaultAttributesSeeder } from './services/default-attributes.seeder';
import { HealthStatus } from './entities/health-status.entity';
import { CacheModule } from '../cache/cache.module';
import { Asset } from '../asset/entities/asset.entity';
import { SharedModule } from '../shared/shared.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Location,
      ComplianceStatus,
      HealthStatus,
      AssetState,
      Criticality,
      Category,
      Department,
      Site,
      Organization,
      SiteMember,
      Asset,
    ]),
    SharedModule,
    CacheModule,
  ],
  controllers: [GlobalAttributesController],
  providers: [GlobalAttributesService, DefaultAttributesSeeder],
  exports: [GlobalAttributesService, DefaultAttributesSeeder],
})
export class GlobalAttributesModule {}
