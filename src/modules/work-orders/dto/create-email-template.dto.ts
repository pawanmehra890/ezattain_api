import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsBoolean,
  IsString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateWorkOrderEmailDto {
  @ApiProperty({
    example: "maintenance@shelter.org",
    description: "Email address to receive work order notifications",
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether this email is active (default: true)",
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: "Maintenance Manager",
    description: "Display name for this email recipient",
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({
    example: "category-uuid-1234",
    description: "Restrict notifications to a specific work order category",
  })
  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  shelterId: string;
}
