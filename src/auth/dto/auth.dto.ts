import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Length,
  IsOptional,
} from 'class-validator';

export class EmailAuthDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsOptional()
  @IsString()
  slug?: string; // Optional slug for organization-specific login
}

export class VerifyCodeDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @Length(10, 10)
  code: string;

  @IsOptional()
  @IsString()
  slug?: string; // Optional slug for organization-specific verification
}

export class GoogleAuthDto {
  @IsString()
  @IsNotEmpty()
  googleCode: string;

  @IsOptional()
  @IsString()
  slug?: string; // Optional slug for organization-specific login
}
