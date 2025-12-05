import { IsNotEmpty, IsEnum } from 'class-validator';
import { SiteMemberRole } from '../entities/site-member.entity';

export class UpdateMemberRoleDto {
  @IsNotEmpty()
  @IsEnum(SiteMemberRole)
  role: SiteMemberRole;
}
