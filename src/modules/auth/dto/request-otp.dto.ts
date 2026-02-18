import { IsEmail, IsNotEmpty, IsIn, IsOptional } from 'class-validator';

export class RequestOtpDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsIn(['admin', 'facility', 'employee'], { message: 'Role must be admin, facility, or employee' })
  @IsOptional()
  role?: 'admin' | 'facility' | 'employee';
}
