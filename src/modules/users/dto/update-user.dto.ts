import { IsNumber, IsString, IsNotEmpty, IsOptional, IsEmail, Matches } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class UpdateUserDto {
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @IsString()
  @IsOptional()
  staffNumber?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsNumber()
  @IsOptional()
  departmentId?: number;

  @IsString()
  @IsOptional()
  punchPwd?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @Matches(/^[\d\s\-\+\(\)]+$/, { message: 'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses' })
  phone?: string;

  // Additional optional fields that can be updated
  @IsString()
  @IsOptional()
  idNumber?: string;

  @IsString()
  @IsOptional()
  mobile?: string;

  @IsString()
  @IsOptional()
  sex?: string;

  @IsString()
  @IsOptional()
  address?: string;

  // Gender can be number (0=male, 1=female) or string ("Male", "Female", etc.)
  @Transform(({ value }) => {
    if (typeof value === 'number') {
      // Convert number to string: 0 = "Male", 1 = "Female"
      return value === 0 ? 'Male' : value === 1 ? 'Female' : 'Other';
    }
    return value;
  })
  @IsString()
  @IsOptional()
  gender?: string; // "Male", "Female", "Other", etc.

  @IsString()
  @IsOptional()
  shelterId?: string; // Can be updated to change user's shelter
}
