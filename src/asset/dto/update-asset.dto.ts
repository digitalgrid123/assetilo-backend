import {
  IsString,
  IsOptional,
  IsNumber,
  IsDate,
  IsBoolean,
  ValidateNested,
  Min,
  Max,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { MaintenanceScheduleConfigDto } from './maintenance.dto';

export class UpdateAssetDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  assetTagId?: string; // Added: matches incoming payload

  @IsOptional()
  @IsString()
  imagePath?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  purchaseDate?: Date;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) =>
    value !== null && value !== undefined ? Number(value) : undefined,
  )
  purchasePrice?: number; // Changed from purchaseCost to match payload

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) =>
    value !== null && value !== undefined ? Number(value) : undefined,
  )
  currentValue?: number;

  @IsOptional()
  @IsString()
  purchasedFrom?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  serialNo?: string; // Changed from serialNumber to match payload

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  warrantyExpiryDate?: Date; // Changed from warrantyExpiry to match payload

  @IsOptional()
  @IsNumber()
  locationId?: number;

  @IsOptional()
  @IsNumber()
  complianceStatusId?: number;

  @IsOptional()
  @IsNumber()
  healthStatusId?: number;

  @IsOptional()
  @IsNumber()
  assetStateId?: number;

  @IsOptional()
  @IsNumber()
  criticalityId?: number;

  @IsOptional()
  @IsNumber()
  categoryId?: number;

  @IsOptional()
  @IsNumber()
  departmentId?: number;

  @IsOptional()
  @IsNumber()
  assignedToId?: number;

  @IsOptional()
  @IsNumber()
  maintainedById?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  failureProbability?: number;

  @IsOptional()
  @IsBoolean()
  maintenanceUpToDate?: boolean;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  lastMaintenanceDate?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  nextMaintenanceDate?: Date;

  @IsOptional()
  @IsString()
  maintenanceScheduleFrequency?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => MaintenanceScheduleConfigDto)
  maintenanceScheduleConfig?: MaintenanceScheduleConfigDto;
}
