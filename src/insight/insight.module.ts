import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InsightService } from './insight.service';
import { InsightController } from './insight.controller';
import { Asset } from '../asset/entities/asset.entity';
import { AssetIssue } from '../asset/entities/asset-issue.entity';
import { Site } from '../organization/entities/site.entity';
import { Organization } from '../organization/entities/organization.entity';
import { SiteMember } from '../organization/entities/site-member.entity';
import { Category } from '../global-attributes/entities/category.entity';
import { AssetState } from '../global-attributes/entities/asset-state.entity';
import { HealthStatus } from '../global-attributes/entities/health-status.entity';
import { ComplianceStatus } from '../global-attributes/entities/compliance-status.entity';
import { CacheModule } from '../cache/cache.module';
import { ScheduleModule } from '@nestjs/schedule';
import { AgentAlert } from './entities/agent-alert.entity';
import { UtilizationAgentService } from './agents/utilization-agent.service';
import { FinanceAgentService } from './agents/finance-agent.service';
import { HealthAgentService } from './agents/health-agent.service';
import { ComplianceAgentService } from './agents/compliance-agent.service';
import { MaintenanceAgentService } from './agents/maintenance-agent.service';
import { OpenAIService } from '../shared/services/openai.service';
import { ConfigModule } from '@nestjs/config';
import { SharedModule } from '../shared/shared.module';
import { CostMonitorController } from './controllers/cost-monitor.controller';
import { CostMonitorService } from './services/cost-monitor.service';
import { AgentConfiguration } from './entities/agent-configuration.entity';
import { AgentConfigurationService } from './services/agent-configuration.service';
import { AlertReminderService } from './services/alert-reminder.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ConfigModule,
    TypeOrmModule.forFeature([
      Asset,
      AssetIssue,
      Site,
      Organization,
      SiteMember,
      Category,
      AssetState,
      HealthStatus,
      ComplianceStatus,
      AgentAlert,
      AgentConfiguration,
    ]),
    CacheModule,
    SharedModule,
  ],
  controllers: [InsightController, CostMonitorController],
  providers: [
    InsightService,
    HealthAgentService,
    FinanceAgentService,
    UtilizationAgentService,
    ComplianceAgentService,
    MaintenanceAgentService,
    CostMonitorService,
    OpenAIService,
    AgentConfigurationService,
    AlertReminderService,
  ],
  exports: [
    InsightService,
    HealthAgentService,
    FinanceAgentService,
    UtilizationAgentService,
    MaintenanceAgentService,
    ComplianceAgentService,
    CostMonitorService,
    AgentConfigurationService,
    AlertReminderService,
  ],
})
export class InsightModule {}
