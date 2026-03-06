import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionService } from './services/permission.service';
import { Site } from '../organization/entities/site.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [TypeOrmModule.forFeature([Site, SiteMember]), CacheModule],
  providers: [PermissionService],
  exports: [PermissionService],
})
export class SharedModule {}
