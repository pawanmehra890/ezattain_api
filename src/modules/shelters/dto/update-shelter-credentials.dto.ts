import { IsString, IsNotEmpty, IsEmail, MinLength } from 'class-validator';

export class UpdateFacilityCredentialsDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password: string;
}

