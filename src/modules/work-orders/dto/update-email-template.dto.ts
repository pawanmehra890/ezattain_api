import { IsEmail, IsOptional, IsBoolean, IsString } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateWorkOrderEmailDto {
  @ApiPropertyOptional({
    example: "new-contact@shelter.org",
    description: "Updated email address",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: false, description: "Toggle active status" })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: "Facilities Lead",
    description: "Updated display name",
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    example: "category-uuid-5678",
    description: "Updated category restriction",
  })
  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  shelterId: string;
}
