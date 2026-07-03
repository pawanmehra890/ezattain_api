import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsOptional,
  MinLength,
  IsNumber,
  IsIn,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateEmployeeDto {
  @ApiProperty({
    example: "John Doe",
    description: "Full name of the employee",
  })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({
    example: "john.doe@shelter.org",
    description: "Employee login email address",
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: "5550100123",
    description: "Local phone number digits (without country code)",
  })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: "+1", description: "Phone country code" })
  @IsString()
  @IsNotEmpty()
  countryCode: string;

  @ApiPropertyOptional({
    example: "dept-uuid-1234",
    description: "Department ID to assign the employee to",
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
  status?: string;

  @ApiProperty({
    example: "Pass@1234",
    description: "Login password (min 6 characters)",
    minLength: 6,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(6, { message: "Password must be at least 6 characters long" })
  password: string;

  @ApiPropertyOptional({
    example: "Manager",
    description: "Custom role name to assign to this employee",
  })
  @IsString()
  @IsOptional()
  customRole?: string;

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description:
      "Shelter (facility) ID — overrides the shelterId from the JWT token",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
