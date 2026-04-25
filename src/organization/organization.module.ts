import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Organization } from './entities/organization.entity';
import { Site } from './entities/site.entity';
import { SiteMember } from './entities/site-member.entity';

import { SiteService } from './services/site.service';
import {
  InvitationController,
  SiteController,
} from './controllers/site.controller';

import { User } from '../auth/entities/user.entity';
import { EmailModule } from '../email/email.module';
import { OrganizationService } from './services/organization.service';
import { OrganizationController } from './controllers/organization.controller';
import { GlobalAttributesModule } from '../global-attributes/global-attributes.module';
import { SharedModule } from '../shared/shared.module';
import { AgentConfiguration } from '../insight/entities/agent-configuration.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Organization,
      Site,
      SiteMember,
      User,
      AgentConfiguration,
    ]),
    EmailModule,
    GlobalAttributesModule,
    SharedModule,
  ],
  providers: [OrganizationService, SiteService],
  controllers: [OrganizationController, SiteController, InvitationController],
  exports: [OrganizationService, SiteService],
})
export class OrganizationModule {}
