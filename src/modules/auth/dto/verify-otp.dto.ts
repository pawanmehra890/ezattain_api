import { IsEmail, IsNotEmpty, IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class VerifyOtpDto {
  @ApiProperty({ example: 'admin@gmail.com', description: 'Email address the OTP was sent to' })
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @ApiProperty({ example: '482910', description: '6-digit OTP sent to email' })
  @IsString()
  @IsNotEmpty({ message: 'OTP is required' })
  otp: string;

  @ApiPropertyOptional({ enum: ['admin', 'shelter', 'employee', 'staff'], example: 'admin', description: 'User role (used for OTP context)' })
  @IsIn(['admin', 'shelter', 'employee', 'staff'], { message: 'Role must be admin, shelter, employee, or staff' })
  @IsOptional()
  role?: 'admin' | 'shelter' | 'employee' | 'staff';
}
