import { Type } from 'class-transformer';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsEnum,
  Min,
  Max,
} from 'class-validator';

export class PeopleFilterDto {
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @IsString()
  @IsOptional()
  search?: string;

  @IsEnum(['name', 'role', 'department', 'lastActive'])
  @IsOptional()
  sortBy?: 'name' | 'role' | 'department' | 'lastActive' = 'name';

  @IsEnum(['ASC', 'DESC'])
  @IsOptional()
  sortOrder?: 'ASC' | 'DESC' = 'ASC';
}

export class TaskFilterDto {
  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(1)
  limit: number = 10;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  @Min(1)
  page: number = 1;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  search?: string;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  assignedToId?: number;

  @Type(() => Number)
  @IsNumber()
  @IsOptional()
  assetId?: number;
}

export class PersonDetailsDto {
  id: number;
  name: string;
  email: string;
  profilePicture?: string | null; // Correct field name from User entity
  role: string;
  department: {
    id: number;
    name: string;
  };
  assetAssignedCount: number;
  maintainedAssetCount: number;
  openTaskCount: number;
  overdueTaskCount: number;
  lastActivity: Date | null;
}

export class PersonSummaryDto {
  id: number;
  name: string;
  email: string;
  profilePicture?: string | null; // Correct field name from User entity
  role: string;
  department: string;
  assetAssignedCount: number;
  maintainedAssetCount: number;
  openTaskCount: number;
  overdueTaskCount: number;
  lastActivity: Date | null;
}
