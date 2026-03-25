import { IsString, IsOptional, MaxLength } from 'class-validator';

export class CreatePersonNoteDto {
  @IsString()
  @MaxLength(255)
  title: string;

  @IsString()
  content: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  documentUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  fileName?: string;
}

export class UpdatePersonNoteDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;

  @IsString()
  @IsOptional()
  content?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2048)
  documentUrl?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  fileName?: string;
}
