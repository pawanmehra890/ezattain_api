import { IsEmail, IsNotEmpty, IsIn, IsOptional } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RequestOtpDto {
  @ApiProperty({
    example: "admin@gmail.com",
    description: "Email address to send the password-reset OTP to",
  })
  @IsEmail({}, { message: "Please provide a valid email address" })
  @IsNotEmpty({ message: "Email is required" })
  email: string;

  @ApiPropertyOptional({
    enum: ["admin", "shelter", "employee"],
    example: "admin",
    description: "Role of the account requesting reset",
  })
  @IsIn(["admin", "shelter", "employee"], {
    message: "Role must be admin, shelter, or employee",
  })
  @IsOptional()
  role?: "admin" | "shelter" | "employee";
}
