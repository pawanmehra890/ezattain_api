import {
  IsNumber,
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEmail,
  IsUUID,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AddUserDto {
  @ApiPropertyOptional({
    example: 1001,
    description:
      "Enroll ID – auto-assigned (max company enroll ID + 1) when omitted",
  })
  @IsNumber()
  @IsOptional()
  enrollId?: number;

  @ApiPropertyOptional({
    example: "944105",
    description:
      "Staff number – auto-assigned as facility code + enroll ID when omitted",
  })
  @IsString()
  @IsOptional()
  staffNumber?: string;

  @ApiProperty({ example: "John Doe", description: "Full name of the client" })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: 3,
    description: "Department ID to assign the client to",
  })
  @IsNumber()
  @IsNotEmpty()
  departmentId: number;

  @ApiProperty({
    example: "1234",
    description: "Punch/PIN password for attendance device",
  })
  @IsString()
  @IsNotEmpty()
  punchPwd: string;

  @ApiPropertyOptional({
    example: "5550100123",
    description: "Local phone number digits (without country code)",
  })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: "+1", description: "Phone country code" })
  @IsString()
  @IsOptional()
  countryCode?: string;

  @ApiPropertyOptional({
    example: "john@example.com",
    description: "Email address",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    example: "Male",
    description: "Gender (stored locally only, not sent to device)",
  })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiPropertyOptional({
    example: "CARES-001",
    description: "CARES system ID (stored locally only)",
  })
  @IsString()
  @IsOptional()
  caresId?: string;

  @ApiPropertyOptional({
    example: "a59fd7fb-7656-495b-85fb-ca5852eea971",
    description: "Shelter/facility UUID (auto-set from JWT for shelter users)",
  })
  @IsUUID()
  @IsOptional()
  shelterId?: string;

  @ApiPropertyOptional({
    example: "123456",
    description: "OTP sent to phone — required before creating a client",
  })
  @IsString()
  @IsOptional()
  phoneOtp?: string;
}
