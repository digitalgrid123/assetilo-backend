import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsOptional,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateChatSessionDto {
  @IsInt()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;
}

export class SendMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;
}

export class UpdateSessionDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;
}

export class GetSessionsDto {
  @IsInt()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 10;

  @IsString()
  @IsOptional()
  search?: string;
}

export class GetMessagesDto {
  @IsInt()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsInt()
  @IsOptional()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 50;

  @IsInt()
  @IsOptional()
  @Type(() => Number)
  siteId?: number;
}
