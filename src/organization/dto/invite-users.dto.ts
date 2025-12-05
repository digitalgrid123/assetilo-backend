import { IsNotEmpty, IsArray, IsEnum, IsEmail } from 'class-validator';
import { SiteMemberRole } from '../entities/site-member.entity';

export class InviteUsersDto {
  @IsNotEmpty()
  @IsArray()
  @IsEmail({}, { each: true })
  emails: string[];

  @IsNotEmpty()
  @IsEnum(SiteMemberRole)
  role: SiteMemberRole;
}
