import { IsString, IsNotEmpty, IsOptional, IsBoolean } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateWorkOrderCategoryDto {
  @ApiProperty({ example: "Plumbing", description: "Category name" })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: "Handles all plumbing related work orders",
    description: "Optional description of the category",
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether this category is active (default: true)",
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description:
      "Shelter (facility) ID — overrides the shelterId from the JWT token",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
