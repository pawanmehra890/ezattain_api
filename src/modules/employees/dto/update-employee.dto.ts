import { IsString, IsOptional, IsEmail, MinLength, IsNumber, IsIn, IsBoolean, Matches } from 'class-validator';

export class UpdateEmployeeDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @Matches(/^\d{10}$/, { message: 'Phone number must be exactly 10 digits' })
  phone?: string;

  @IsString()
  @IsOptional()
  department?: string;

  @IsNumber()
  @IsOptional()
  @IsIn([0, 1], { message: 'Sex must be 0 (male) or 1 (female)' })
  sex?: number; // 0 for male, 1 for female

  @IsString()
  @IsOptional()
  @IsIn(['active', 'inactive'], { message: 'Status must be "active" or "inactive"' })
  status?: string; // 'active' or 'inactive'

  @IsString()
  @IsOptional()
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  // Note: shelterId cannot be updated via this endpoint
  // Note: role cannot be updated via this endpoint
}

