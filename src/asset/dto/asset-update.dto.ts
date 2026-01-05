import { IsString } from 'class-validator';

export class CreateAssetUpdateDto {
  @IsString()
  content: string;
}
