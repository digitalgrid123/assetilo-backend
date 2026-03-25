import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AgentType,
  AlertSeverity,
  AlertStatus,
} from '../../insight/entities/agent-alert.entity';

export class GetAgentAlertsDto {
  @IsInt()
  @Type(() => Number)
  siteId: number;

  @IsEnum(AgentType)
  @IsOptional()
  agentType?: AgentType;

  @IsEnum(AlertSeverity)
  @IsOptional()
  severity?: AlertSeverity;

  @IsEnum(AlertStatus)
  @IsOptional()
  status?: AlertStatus = AlertStatus.ACTIVE;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 20;
}

export class DismissAlertDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

export class RunAgentDto {
  @IsInt()
  @Type(() => Number)
  siteId: number;

  @IsEnum(AgentType)
  agentType: AgentType;
}
