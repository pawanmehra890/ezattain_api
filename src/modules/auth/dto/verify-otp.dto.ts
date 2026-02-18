import { IsEmail, IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';

export class VerifyOtpDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'OTP is required' })
  otp: string;

  @IsIn(['admin', 'facility', 'employee', 'staff'], { message: 'Role must be admin, facility, employee, or staff' })
  @IsOptional()
  role?: 'admin' | 'facility' | 'employee' | 'staff';
}
