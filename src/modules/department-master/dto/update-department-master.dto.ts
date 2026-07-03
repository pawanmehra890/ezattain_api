import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from "class-validator";

export class UpdateDepartmentMasterDto {
  @ApiProperty({ description: "Department title", example: "Engineering" })
  @IsString()
  @IsNotEmpty({ message: "Title is required" })
  title: string;

  @ApiPropertyOptional({
    description: "Whether the department is active",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
