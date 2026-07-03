import { IsString, IsNotEmpty, IsOptional } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateDepartmentDto {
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
