import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEmail,
  IsString,
  IsOptional,
  IsBoolean,
  MinLength,
} from "class-validator";

export class CreateTeamMemberDto {
  @ApiProperty({ example: "john.doe@example.com" })
  @IsEmail()
  email: string;

  @ApiProperty({ example: "SecurePass@123" })
  @IsString()
  @MinLength(6)
  password: string;

  @ApiPropertyOptional({ example: "John" })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: "Doe" })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({ example: "+1234567890" })
  @IsString()
  @IsOptional()
  mobileNumber?: string;

  @ApiPropertyOptional({
    example: "manager",
    description:
      "Deprecated — team members are always created with customRole sub_admin",
  })
  @IsString()
  @IsOptional()
  customRole?: string;
}

export class UpdateTeamMemberDto {
  @ApiPropertyOptional({ example: "Jane" })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: "Doe" })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({ example: "+1234567890" })
  @IsString()
  @IsOptional()
  mobileNumber?: string;

  @ApiPropertyOptional({ example: "supervisor" })
  @IsString()
  @IsOptional()
  customRole?: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ example: "NewPass@123" })
  @IsString()
  @MinLength(6)
  @IsOptional()
  password?: string;
}
