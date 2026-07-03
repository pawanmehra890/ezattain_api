import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from "class-validator";

export class CreateDepartmentNameDto {
  @ApiProperty({ description: "Department name label", example: "Staff" })
  @IsString()
  @IsNotEmpty({ message: "Department name is required" })
  name: string;

  @ApiPropertyOptional({
    description: "Display order (lower first)",
    example: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @ApiPropertyOptional({
    description: "Whether the name is available in dropdowns",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
