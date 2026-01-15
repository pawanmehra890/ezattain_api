import { IsEmail, IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';

export class VerifyOtpDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'OTP is required' })
  otp: string;

  @IsIn(['admin', 'shelter', 'employee'], { message: 'Role must be admin, shelter, or employee' })
  @IsOptional()
  role?: 'admin' | 'shelter' | 'employee';
}
