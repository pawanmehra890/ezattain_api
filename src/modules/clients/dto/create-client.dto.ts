import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEmail, IsDateString } from 'class-validator';

export class CreateClientDto {
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  phone: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsNumber()
  @IsOptional()
  sex?: number; // 0 for male, 1 for female

  @IsString()
  @IsOptional()
  gender?: string; // "Male", "Female", "Other", etc.

  @IsString()
  @IsOptional()
  idNumber?: string;

  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @IsString()
  @IsOptional()
  emergencyContact?: string;

  @IsString()
  @IsOptional()
  emergencyPhone?: string;

  @IsString()
  @IsOptional()
  notes?: string;

  @IsString()
  @IsOptional()
   caresId?: string;

  @IsString()
  @IsOptional()
  facilityId?: string; // Can be updated when updating a client
}

