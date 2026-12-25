import { ApiSchema } from '@nestjs/swagger';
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

@ApiSchema({ name: 'AssetUpdateHealthStatusDto' })
export class UpdateHealthStatusDto {
  @IsNumber()
  healthStatusId: number;
}

@ApiSchema({ name: 'AssetUpdateComplianceStatusDto' })
export class UpdateComplianceStatusDto {
  @IsNumber()
  complianceStatusId: number;
}

@ApiSchema({ name: 'AssetUpdateCriticalityDto' })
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
