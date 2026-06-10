import { IsString, IsOptional, IsBoolean } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateOrganisationDto {
  @ApiProperty({
    example: "City Shelter Network",
    description: "Organisation name",
  })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: "United States", description: "Country" })
  @IsOptional()
  @IsString()
  country?: string;

  @ApiPropertyOptional({
    example: "California",
    description: "State or province",
  })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({
    example: "data:image/png;base64,...",
    description: "Base64 organisation logo",
  })
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether the organisation is active",
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
