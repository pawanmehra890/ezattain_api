import { IsString, MinLength, IsNotEmpty } from 'class-validator';

export class UpdateAdminPasswordDto {
  @IsNotEmpty({ message: 'Password is required' })
  @IsString({ message: 'Password must be a string' })
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password: string;
}
