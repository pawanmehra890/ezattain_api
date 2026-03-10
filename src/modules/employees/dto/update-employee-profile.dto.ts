import { IsString, IsOptional, IsEmail, MinLength, IsNumber, IsIn } from 'class-validator';

export class UpdateEmployeeProfileDto {
  @IsString()
  @IsOptional()
  fullName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  // Base64 profile picture string
  @IsString()
  @IsOptional()
  profilePicture?: string;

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

  @IsString()
  @IsOptional()
  currentPassword?: string; // Required when password is being updated

  // Note: shelterId, role, isActive, isDeleted cannot be updated via this endpoint

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsString()
  @IsOptional()
  mobileNumber?: string;
}
