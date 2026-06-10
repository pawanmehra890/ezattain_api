import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  IsIn,
  IsOptional,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class VerifyOtpResetPasswordDto {
  @ApiProperty({
    example: "admin@gmail.com",
    description: "Email address of the account",
  })
  @IsEmail({}, { message: "Please provide a valid email address" })
  @IsNotEmpty({ message: "Email is required" })
  email: string;

  @ApiProperty({ example: "482910", description: "6-digit OTP sent to email" })
  @IsString()
  @IsNotEmpty({ message: "OTP is required" })
  otp: string;

  @ApiProperty({
    example: "NewPass@123",
    description: "New password (min 6 characters)",
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty({ message: "Password is required" })
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password: string;

  @ApiPropertyOptional({
    enum: ["admin", "shelter", "employee"],
    example: "admin",
    description: "Role of the account",
  })
  @IsIn(["admin", "shelter", "employee"], {
    message: "Role must be admin, shelter, or employee",
  })
  @IsOptional()
  role?: "admin" | "shelter" | "employee";
}
