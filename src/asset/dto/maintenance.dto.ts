import {
  IsOptional,
  IsNumber,
  IsDate,
  IsBoolean,
  IsArray,
  IsEnum,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export enum MaintenanceScheduleFrequency {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  YEARLY = 'YEARLY',
  CUSTOM = 'CUSTOM',
}

export class MaintenanceScheduleConfigDto {
  @IsEnum(MaintenanceScheduleFrequency)
  frequency: MaintenanceScheduleFrequency;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  customDays?: number[];

  @IsDate()
  @Type(() => Date)
  startDate: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @IsBoolean()
  neverEnding: boolean;

  @IsOptional()
  @IsBoolean()
  excludeWeekends?: boolean;
}

export class MaintenanceScheduleDto {
  @IsEnum(MaintenanceScheduleFrequency)
  frequency: MaintenanceScheduleFrequency;

  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  customDays?: number[];

  @IsDate()
  @Type(() => Date)
  startDate: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endDate?: Date;

  @IsBoolean()
  neverEnding: boolean;

  @IsOptional()
  @IsBoolean()
  excludeWeekends?: boolean;
}

export class UpdateMaintenanceDto {
  @IsOptional()
  @IsBoolean()
  maintenanceUpToDate?: boolean;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastMaintenanceDate?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  nextMaintenanceDate?: Date;

  @IsOptional()
  @IsNumber()
  maintainedById?: number;
}

export class UpdateFailureProbabilityDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  failureProbability: number;
}
