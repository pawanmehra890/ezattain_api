import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from "class-validator";

export class CreateDeviceModelNameDto {
  @ApiProperty({ description: "Device model name label", example: "EZ08T" })
  @IsString()
  @IsNotEmpty({ message: "Model name is required" })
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
    description: "Whether the model is available in dropdowns",
    example: true,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
