import { IsString, IsOptional, IsUrl } from 'class-validator';

export class CreatePersonNoteDto {
  @IsString()
  title: string;

  @IsString()
  content: string;

  @IsUrl()
  @IsOptional()
  documentUrl?: string;

  @IsString()
  @IsOptional()
  fileName?: string;
}

export class UpdatePersonNoteDto {
  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsUrl()
  @IsOptional()
  documentUrl?: string;

  @IsString()
  @IsOptional()
  fileName?: string;
}
