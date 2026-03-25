import {
  IsNotEmpty,
  IsArray,
  IsEnum,
  IsEmail,
  ArrayMaxSize,
  ArrayMinSize,
} from 'class-validator';
import { SiteMemberRole } from '../entities/site-member.entity';

export class InviteUsersDto {
  @IsNotEmpty()
  @IsArray()
  @ArrayMinSize(1, { message: 'At least one email address is required' })
  @ArrayMaxSize(50, {
    message: 'Cannot invite more than 50 users in a single request',
  })
  @IsEmail({}, { each: true })
  emails: string[];

  @IsNotEmpty()
  @IsEnum(SiteMemberRole)
  role: SiteMemberRole;
}
