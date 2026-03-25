import { IsEmail, IsNotEmpty } from 'class-validator';

export class SeedDemoDto {
  @IsNotEmpty()
  @IsEmail()
  email: string;
}
