import {
  IsString,
  IsOptional,
  IsArray,
  IsDateString,
  IsInt,
  IsEnum,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IssueStatus } from '../entities/asset-issue.entity';

export class CreateAssetIssueDto {
  @IsString()
  @MaxLength(255)
  name: string;

  @IsInt()
  assetId: number;

  @IsInt()
  reportedBy: number;

  @IsDateString()
  reportedDate: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imagePaths?: string[]; // Changed from 'images' to 'imagePaths' for clarity
  // These should be file paths returned from the upload endpoint
  // Example: ["/uploads/issues/issue-uuid.jpg", "/uploads/issues/issue-uuid.png"]

  @IsOptional()
  @IsInt()
  maintainedBy?: number;

  @IsOptional()
  @IsEnum(IssueStatus)
  status?: IssueStatus;
}

export class UpdateAssetIssueDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  imagePaths?: string[]; // Changed from 'images' to 'imagePaths'
  // Set to empty array [] to clear all images, or provide new paths to replace

  @IsOptional()
  @IsDateString()
  reportedDate?: string;

  @IsOptional()
  @IsInt()
  reportedBy?: number;

  @IsOptional()
  @IsInt()
  maintainedBy?: number;

  @IsOptional()
  @IsEnum(IssueStatus)
  status?: IssueStatus;
}

export class AssetIssueFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  assetId?: number;

  @IsOptional()
  @IsEnum(IssueStatus)
  status?: IssueStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  reportedBy?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  maintainedBy?: number;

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
}
