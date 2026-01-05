import { IsString, IsOptional, IsNumber, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class AssetFilterDto {
  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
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
