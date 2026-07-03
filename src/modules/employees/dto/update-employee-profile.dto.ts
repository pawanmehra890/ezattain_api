import {
  IsString,
  IsOptional,
  IsEmail,
  MinLength,
  IsNumber,
  IsIn,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateEmployeeProfileDto {
  @ApiPropertyOptional({ example: "John Doe", description: "Full name" })
  @IsString()
  @IsOptional()
  fullName?: string;

  @ApiPropertyOptional({
    example: "john.doe@shelter.org",
    description: "Login email address",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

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

  @ApiPropertyOptional({
    example: "data:image/png;base64,...",
    description: "Base64-encoded profile picture",
  })
  @IsString()
  @IsOptional()
  profilePicture?: string;

  @ApiPropertyOptional({
    example: "dept-uuid-1234",
    description: "Department ID",
  })
  @IsString()
  @IsOptional()
  department?: string;

  @ApiPropertyOptional({
    example: 0,
    enum: [0, 1],
    description: "Sex – 0 for male, 1 for female",
  })
  @IsNumber()
  @IsOptional()
  @IsIn([0, 1], { message: "Sex must be 0 (male) or 1 (female)" })
  sex?: number;

  @ApiPropertyOptional({
    example: "active",
    enum: ["active", "inactive"],
    description: "Employment status",
  })
  @IsString()
  @IsOptional()
  @IsIn(["active", "inactive"], {
    message: 'Status must be "active" or "inactive"',
  })
  status?: string;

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

  @ApiPropertyOptional({ example: "John", description: "First name" })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: "Doe", description: "Last name" })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    example: "5550100101",
    description: "Local mobile number digits (without country code)",
  })
  @IsString()
  @IsOptional()
  mobileNumber?: string;

  @ApiPropertyOptional({ example: "+1", description: "Mobile country code" })
  @IsString()
  @IsOptional()
  mobileCountryCode?: string;
}
