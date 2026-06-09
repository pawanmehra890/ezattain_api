import {
  IsString,
  IsOptional,
  IsEmail,
  MinLength,
  IsNumber,
  IsIn,
  IsBoolean,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateEmployeeDto {
  @ApiPropertyOptional({
    example: "Jane Doe",
    description: "Full name of the employee",
  })
  @IsString()
  @IsOptional()
  fullName?: string;

  @ApiPropertyOptional({
    example: "jane.doe@shelter.org",
    description: "Employee login email address",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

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
    example: "dept-uuid-1234",
    description: "Department ID",
  })
  @IsString()
  @IsOptional()
  department?: string;

  @ApiPropertyOptional({
    example: 1,
    enum: [0, 1],
    description: "Sex – 0 for male, 1 for female",
  })
  @IsNumber()
  @IsOptional()
  @IsIn([0, 1], { message: "Sex must be 0 (male) or 1 (female)" })
  sex?: number;

  @ApiPropertyOptional({
    example: "inactive",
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
    description: "New login password (min 6 characters)",
    minLength: 6,
  })
  @IsString()
  @IsOptional()
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether the employee account is active",
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: "Supervisor",
    description:
      "Custom role name assigned by the shelter (must match an existing Role name)",
  })
  @IsString()
  @IsOptional()
  customRole?: string;
}
