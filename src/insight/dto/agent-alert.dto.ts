// src/insight/dto/agent-alert.dto.ts
import {
  IsEnum,
  IsNumber,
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
  AlertScope,
} from '../entities/agent-alert.entity';

export class GetAgentAlertsDto {
  // For site-specific alerts
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;

  // For global/org-level alerts
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  organizationId?: number;

  @IsEnum(AlertScope)
  @IsOptional()
  scope?: AlertScope;

  @IsEnum(AgentType)
  @IsOptional()
  agentType?: AgentType;

  @IsEnum(AlertSeverity)
  @IsOptional()
  severity?: AlertSeverity;

  @IsEnum(AlertStatus)
  @IsOptional()
  status?: AlertStatus;

  @IsNumber()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number;

  @IsNumber()
  @IsOptional()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number;
}

export class DismissAlertDto {
  @IsString()
  @IsOptional()
  @MaxLength(500)
  reason?: string;
}

export class RunAgentDto {
  // Provide either siteId (site-specific) or organizationId (global)
  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;

  @IsNumber()
  @IsOptional()
  @Type(() => Number)
  organizationId?: number;

  @IsEnum(AgentType)
  agentType: AgentType;
}
