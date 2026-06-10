import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsArray,
  ValidateNested,
  ArrayMinSize,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class DepartmentRowDto {
  @ApiProperty({ description: "Department name", example: "Human Resources" })
  @IsString()
  @IsNotEmpty({ message: "Department name is required" })
  name: string;

  @ApiPropertyOptional({ description: "Department code", example: "HR-001" })
  @IsString()
  @IsOptional()
  code?: string;

  @ApiPropertyOptional({
    description: "Department phone number",
    example: "+1 555 000 0000",
  })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    description: "Optional remark / notes",
    example: "Main HR department",
  })
  @IsString()
  @IsOptional()
  remark?: string;
}

export class CompanyCreateDepartmentDto {
  @ApiProperty({
    description: "Facility (shelter) ID to associate departments with",
    example: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  })
  @IsString()
  @IsNotEmpty({ message: "Facility ID is required" })
  facilityId: string;

  @ApiProperty({
    description: "One or more department rows to create",
    type: [DepartmentRowDto],
  })
  @IsArray()
  @ArrayMinSize(1, { message: "At least one department row is required" })
  @ValidateNested({ each: true })
  @Type(() => DepartmentRowDto)
  departments: DepartmentRowDto[];
}
