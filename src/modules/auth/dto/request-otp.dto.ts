import { IsEmail, IsNotEmpty, IsIn, IsOptional } from 'class-validator';

export class RequestOtpDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;

  @IsIn(['admin', 'shelter', 'employee'], { message: 'Role must be admin, shelter, or employee' })
  @IsOptional()
  role?: 'admin' | 'shelter' | 'employee';
}
