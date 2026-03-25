import {
  IsOptional,
  IsInt,
  IsBoolean,
  IsString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AssetFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page must be an integer' })
  @Min(1, { message: 'page must be at least 1' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit must be an integer' })
  @Min(1, { message: 'limit must be at least 1' })
  @Max(100, { message: 'limit cannot exceed 100' })
  limit?: number = 10;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Search query cannot exceed 200 characters' })
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  categoryId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  healthStatusId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  complianceStatusId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assetStateId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  criticalityId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  departmentId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  locationId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assignedToId?: number;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  maintenanceUpToDate?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  maintainedById?: number;
}
