import { IsString, IsOptional, IsNumber, IsEnum, IsUrl } from 'class-validator';
import { DocumentType } from '../entities/asset-document.entity';

export class CreateAssetDocumentDto {
  @IsEnum(DocumentType)
  type: DocumentType;

  @IsString()
  name: string;

  @IsString()
  @IsUrl()
  url: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsNumber()
  fileSize?: number;
}

export class UpdateHealthStatusDto {
  @IsNumber()
  healthStatusId: number;
}

export class UpdateComplianceStatusDto {
  @IsNumber()
  complianceStatusId: number;
}

export class UpdateCriticalityDto {
  @IsNumber()
  criticalityId: number;
}

export class UpdateAssetStateDto {
  @IsNumber()
  assetStateId: number;
}

export class UpdateAssignedToDto {
  @IsNumber()
  assignedToId: number;
}

export class UpdateMaintainedByDto {
  @IsNumber()
  maintainedById: number;
}
