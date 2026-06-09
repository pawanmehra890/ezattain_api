import { IsString, IsOptional, IsEmail, MinLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateShelterProfileDto {
  @ApiPropertyOptional({
    example: "Downtown Shelter",
    description: "Shelter display name",
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    example: "123 Main St",
    description: "Street address",
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: "New York", description: "City" })
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional({
    example: "5550100123",
    description: "Local contact phone digits (without country code)",
  })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    example: "+1",
    description: "Contact phone country code",
  })
  @IsString()
  @IsOptional()
  countryCode?: string;

  @ApiPropertyOptional({ example: "NY", description: "State abbreviation" })
  @IsString()
  @IsOptional()
  state?: string;

  @ApiPropertyOptional({ example: "10001", description: "ZIP code" })
  @IsString()
  @IsOptional()
  zipCode?: string;

  @ApiPropertyOptional({
    example: "shelter@example.com",
    description: "Login email address",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    example: "billing@shelter.org",
    description: "Billing contact email",
  })
  @IsEmail()
  @IsOptional()
  billingEmail?: string;

  @ApiPropertyOptional({
    example: "api-token-xyz",
    description: "Integration API token",
  })
  @IsString()
  @IsOptional()
  token?: string;

  @ApiPropertyOptional({
    example: "CUST-001",
    description: "External customer ID",
  })
  @IsString()
  @IsOptional()
  customerId?: string;

  @ApiPropertyOptional({ example: "DHS-9876", description: "DHS identifier" })
  @IsString()
  @IsOptional()
  dhsid?: string;

  @ApiPropertyOptional({
    example: "NewPass@123",
    description: "New password (min 6 chars) – requires currentPassword",
    minLength: 6,
  })
  @IsString()
  @IsOptional()
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password?: string;

  @ApiPropertyOptional({
    example: "OldPass@123",
    description: "Current password – required when updating password",
  })
  @IsString()
  @IsOptional()
  currentPassword?: string;

  @ApiPropertyOptional({
    example: "org-uuid-5678",
    description: "Parent organisation ID",
  })
  @IsString()
  @IsOptional()
  organisationId?: string;

  @ApiPropertyOptional({
    example: "data:image/png;base64,...",
    description: "Base64-encoded profile logo image",
  })
  @IsString()
  @IsOptional()
  profileLogo?: string;

  @ApiPropertyOptional({
    example: "noreply@shelter.org",
    description: 'Custom "From" email address for outbound emails',
  })
  @IsEmail()
  @IsOptional()
  fromEmail?: string;

  @ApiPropertyOptional({
    example: "Downtown Shelter Notifications",
    description: 'Custom "From" name for outbound emails',
  })
  @IsString()
  @IsOptional()
  fromName?: string;

  @ApiPropertyOptional({
    example: "Jane",
    description: "Shelter contact first name",
  })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({
    example: "Doe",
    description: "Shelter contact last name",
  })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    example: "5550100199",
    description: "Local mobile number digits (without country code)",
  })
  @IsString()
  @IsOptional()
  mobileNumber?: string;

  @ApiPropertyOptional({ example: "+1", description: "Mobile country code" })
  @IsString()
  @IsOptional()
  mobileCountryCode?: string;

  @ApiPropertyOptional({
    example: "America/New_York",
    description: "IANA timezone identifier",
  })
  @IsString()
  @IsOptional()
  timezone?: string;

  @ApiPropertyOptional({
    example: "America/New_York",
    description: "IANA timezone for Yunatt attendance punch times",
  })
  @IsString()
  @IsOptional()
  attendance_timezone?: string;
}
