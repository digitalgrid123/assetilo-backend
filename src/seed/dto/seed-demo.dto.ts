import { IsEmail } from 'class-validator';

export class SeedDemoDto {
  @IsEmail()
  email: string;
}
