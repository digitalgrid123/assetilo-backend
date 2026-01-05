import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  IsInt,
  IsHexColor,
  IsArray,
  Min,
  ArrayMinSize,
} from 'class-validator';

// Location DTO
export class CreateLocationDto {
  @IsString()
  @IsNotEmpty({ message: 'Location name is required' })
  @MaxLength(255, { message: 'Location name cannot exceed 255 characters' })
  name: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateLocationDto {
  @IsString()
  @IsOptional()
  @MaxLength(255, { message: 'Location name cannot exceed 255 characters' })
  name?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Compliance Status DTO
export class CreateComplianceStatusDto {
  @IsString()
  @IsNotEmpty({ message: 'Compliance status name is required' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateComplianceStatusDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Health Status DTO (renamed from Asset Health)
export class CreateHealthStatusDto {
  @IsString()
  @IsNotEmpty({ message: 'Health status name is required' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @IsHexColor({ message: 'Color must be a valid hex color' })
  color?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateHealthStatusDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsString()
  @IsOptional()
  @IsHexColor()
  color?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Asset State DTO
export class CreateAssetStateDto {
  @IsString()
  @IsNotEmpty({ message: 'Asset state name is required' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateAssetStateDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Criticality DTO
export class CreateCriticalityDto {
  @IsString()
  @IsNotEmpty({ message: 'Criticality name is required' })
  @MaxLength(255)
  name: string;

  @IsInt()
  @IsOptional()
  level?: number;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateCriticalityDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsInt()
  @IsOptional()
  level?: number;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Category DTO
export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty({ message: 'Category name is required' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateCategoryDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}

// Department DTO
export class CreateDepartmentDto {
  @IsString()
  @IsNotEmpty({ message: 'Department name is required' })
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds: number[];
}

export class UpdateDepartmentDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @ArrayMinSize(1, { message: 'At least one site must be selected' })
  @Min(1, { each: true, message: 'Site ID must be greater than 0' })
  siteIds?: number[];
}
