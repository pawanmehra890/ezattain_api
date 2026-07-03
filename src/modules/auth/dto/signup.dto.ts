import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  IsOptional,
  IsIn,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class SignupDto {
  @ApiProperty({
    example: "company@example.com",
    description: "Company email address",
  })
  @IsEmail({}, { message: "Please provide a valid email" })
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: "StrongPass@123",
    description: "Password (min 6 characters)",
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6, { message: "Password must be at least 6 characters" })
  password: string;

  @ApiProperty({ example: "John", description: "First name" })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: "Doe", description: "Last name" })
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({ example: "+1234567890", description: "Mobile number" })
  @IsString()
  @IsNotEmpty()
  mobileNumber: string;

  @ApiPropertyOptional({
    example: "company",
    description: 'Role for the account (defaults to "company")',
    default: "company",
  })
  @IsOptional()
  @IsString()
  @IsIn(["company"], { message: 'Role must be "company"' })
  role?: string;
}
