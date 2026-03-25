import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionService } from './services/permission.service';
import { Site } from '../organization/entities/site.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { CacheModule } from '../cache/cache.module';
import { OpenAIService } from './services/openai.service';
import { ConfigModule } from '@nestjs/config';
import { CostMonitorService } from '../insight/services/cost-monitor.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Site, SiteMember]),
    CacheModule,
    ConfigModule,
  ],
  providers: [PermissionService, OpenAIService, CostMonitorService],
  exports: [PermissionService, OpenAIService, CostMonitorService],
})
export class SharedModule {}
