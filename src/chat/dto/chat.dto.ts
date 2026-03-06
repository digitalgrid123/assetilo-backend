import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsOptional,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateChatSessionDto {
  @IsNumber()
  @IsOptional() // ← CHANGED: Make optional for global chat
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
}

export class UpdateSessionDto {
  @IsString()
  @IsOptional()
  @MaxLength(255)
  title?: string;
}

export class GetSessionsDto {
  @IsNumber()
  @IsOptional() // ← CHANGED: Make optional for global queries
  @Type(() => Number)
  siteId?: number;

  @IsNumber()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsNumber()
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
  @IsNumber()
  @IsOptional()
  @Min(1)
  @Type(() => Number)
  page?: number = 1;

  @IsNumber()
  @IsOptional()
  @Min(1)
  @Max(100)
  @Type(() => Number)
  limit?: number = 50;
}
