import { IsString, IsNotEmpty, IsOptional } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class ClientPhoneOtpSendDto {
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

export class ClientPhoneOtpVerifyDto {
  @ApiPropertyOptional({
    example: 105,
    description:
      "Client enroll ID — when provided, the verified number/status is saved to the client record",
  })
  @IsOptional()
  enrollId?: number | string;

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

  @ApiProperty({
    example: "123456",
    description: "The 6-digit OTP the client received",
  })
  @IsString()
  @IsNotEmpty()
  otp: string;
}

export class ClientEmailVerificationSendDto {
  @ApiProperty({ example: 105, description: "Client enroll ID" })
  @IsNotEmpty()
  enrollId: number | string;

  @ApiPropertyOptional({
    example: "jane@example.com",
    description:
      "Email address to send the verification link to (updates the client record if provided)",
  })
  @IsString()
  @IsOptional()
  email?: string;
}
