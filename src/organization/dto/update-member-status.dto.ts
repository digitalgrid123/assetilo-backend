import { IsNotEmpty, IsEnum } from 'class-validator';
import { InvitationStatus } from '../entities/site-member.entity';

export class UpdateMemberStatusDto {
  @IsNotEmpty()
  @IsEnum(InvitationStatus)
  status: InvitationStatus;
}
