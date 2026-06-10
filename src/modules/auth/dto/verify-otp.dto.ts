import {
  IsEmail,
  IsNotEmpty,
  IsString,
  IsOptional,
  IsIn,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class VerifyOtpDto {
  @ApiProperty({
    example: "admin@gmail.com",
    description: "Email address the OTP was sent to",
  })
  @IsEmail({}, { message: "Please provide a valid email address" })
  @IsNotEmpty({ message: "Email is required" })
  email: string;

  @ApiProperty({ example: "482910", description: "6-digit OTP sent to email" })
  @IsString()
  @IsNotEmpty({ message: "OTP is required" })
  otp: string;

  @ApiPropertyOptional({
    enum: ["admin", "shelter", "employee", "staff", "team_member", "company"],
    example: "admin",
    description: "User role (used for OTP context)",
  })
  @IsIn(["admin", "shelter", "employee", "staff", "team_member", "company"], {
    message:
      "Role must be admin, shelter, employee, staff, team_member, or company",
  })
  @IsOptional()
  role?: "admin" | "shelter" | "employee" | "staff" | "team_member" | "company";
}
