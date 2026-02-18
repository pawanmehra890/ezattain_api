import { IsNumber, IsString, IsNotEmpty, IsOptional, IsEmail, Matches } from 'class-validator';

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
  @Matches(/^[\d\s\-\+\(\)]+$/, {
    message:
      'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses',
  })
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

  // Gender string used only for local DB update (mapped to sex in service)
  @IsString()
  @IsOptional()
  gender?: string;

  // Cares ID (mapped to icCard in entity)
  @IsString()
  @IsOptional()
  caresId?: string;

  // Allow changing user's facility in update
  @IsString()
  @IsOptional()
  facilityId?: string;
}
