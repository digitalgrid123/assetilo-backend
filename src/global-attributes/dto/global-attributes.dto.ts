import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  IsInt,
  IsHexColor,
} from 'class-validator';

// Location DTO
export class CreateLocationDto {
  @IsString()
  @IsNotEmpty({ message: 'Location name is required' })
  @MaxLength(255, { message: 'Location name cannot exceed 255 characters' })
  name: string;
}

export class UpdateLocationDto {
  @IsString()
  @IsOptional()
  @MaxLength(255, { message: 'Location name cannot exceed 255 characters' })
  name?: string;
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
}

// Asset Health DTO
export class CreateAssetHealthDto {
  @IsString()
  @IsNotEmpty({ message: 'Asset health name is required' })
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
}

export class UpdateAssetHealthDto {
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
}
