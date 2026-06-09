import { IsString, IsOptional, IsBoolean } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateWorkOrderCategoryDto {
  @ApiPropertyOptional({
    example: "Electrical",
    description: "Updated category name",
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    example: "Handles electrical repairs and installations",
    description: "Updated description",
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: false, description: "Toggle active status" })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
