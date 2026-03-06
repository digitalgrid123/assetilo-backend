import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AssetFilterDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1, { message: 'page must be at least 1' })
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  @Min(1, { message: 'limit must be at least 1' })
  @Max(100, { message: 'limit cannot exceed 100' })
  limit?: number = 10;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  categoryId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  healthStatusId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  complianceStatusId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  assetStateId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  criticalityId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  departmentId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  locationId?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  assignedToId?: number;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  maintenanceUpToDate?: boolean;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  maintainedById?: number; // Add this line
}
