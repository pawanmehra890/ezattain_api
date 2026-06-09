import { IsString, IsNotEmpty, IsOptional, IsUUID } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class EmployeePhoneOtpSendDto {
  @ApiProperty({
    example: "5550100123",
    description: "Local phone digits (without country code)",
  })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: "+1", description: "Phone country code" })
  @IsString()
  @IsOptional()
  countryCode?: string;
}

export class EmployeePhoneOtpVerifyDto {
  @ApiPropertyOptional({
    example: "uuid",
    description: "Employee ID — when provided, verified number/status is saved",
  })
  @IsUUID()
  @IsOptional()
  employeeId?: string;

  @ApiProperty({ example: "5550100123" })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: "+1" })
  @IsString()
  @IsOptional()
  countryCode?: string;

  @ApiProperty({ example: "123456" })
  @IsString()
  @IsNotEmpty()
  otp: string;
}

export class EmployeeEmailVerificationSendDto {
  @ApiProperty({ example: "uuid", description: "Employee UUID" })
  @IsUUID()
  @IsNotEmpty()
  employeeId: string;

  @ApiPropertyOptional({ example: "jane@shelter.org" })
  @IsString()
  @IsOptional()
  email?: string;
}
