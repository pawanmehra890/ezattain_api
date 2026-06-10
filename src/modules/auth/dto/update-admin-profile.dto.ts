import { IsString, IsOptional } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateAdminProfileDto {
  @ApiPropertyOptional({ example: "John", description: "Admin first name" })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: "Doe", description: "Admin last name" })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    example: "5550100123",
    description: "Local mobile number digits (without country code)",
  })
  @IsString()
  @IsOptional()
  mobileNumber?: string;

  @ApiPropertyOptional({ example: "+1", description: "Mobile country code" })
  @IsString()
  @IsOptional()
  countryCode?: string;

  @ApiPropertyOptional({
    example: "America/New_York",
    description: "IANA timezone identifier",
  })
  @IsString()
  @IsOptional()
  timezone?: string;

  @ApiPropertyOptional({
    description: "Base64-encoded profile picture (admin/company users)",
  })
  @IsString()
  @IsOptional()
  profilePicture?: string;

  @ApiPropertyOptional({
    example: "Acme Corp",
    description: "Company name (stored on company registration record)",
  })
  @IsString()
  @IsOptional()
  companyName?: string;

  @ApiPropertyOptional({
    example: "123 Main St, City, State",
    description: "Company address (stored on company registration record)",
  })
  @IsString()
  @IsOptional()
  companyAddress?: string;
}
