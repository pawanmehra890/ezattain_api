import { IsString, IsOptional, IsEmail, MinLength } from 'class-validator';

export class UpdateShelterProfileDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  zipCode?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsEmail()
  @IsOptional()
  billingEmail?: string;

  @IsString()
  @IsOptional()
  token?: string;

  @IsString()
  @IsOptional()
  customerId?: string;

  @IsString()
  @IsOptional()
  dhsid?: string;

  @IsString()
  @IsOptional()
  @MinLength(6, { message: 'Password must be at least 6 characters long' })
  password?: string;

  @IsString()
  @IsOptional()
  currentPassword?: string; // Required when password is being updated

  // Note: code, role, isActive, isDeleted cannot be updated via this endpoint (system-managed)

  @IsString()
  @IsOptional()
  organisationId?: string;

  @IsString()
  @IsOptional()
  profileLogo?: string; // Base64 encoded image

  @IsEmail()
  @IsOptional()
  fromEmail?: string; // Custom "from" email address for emails sent by this shelter

  @IsString()
  @IsOptional()
  fromName?: string; // Custom "from" name for emails sent by this shelter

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
