import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEmail,
  IsDateString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateClientDto {
  @ApiProperty({
    example: "Jane Smith",
    description: "Full name of the client",
  })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({
    example: "jane.smith@email.com",
    description: "Client email address",
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: "5550100123",
    description: "Local phone number digits (without country code)",
  })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: "+1", description: "Phone country code" })
  @IsString()
  @IsOptional()
  countryCode?: string;

  @ApiPropertyOptional({
    example: "123 Main St, Springfield",
    description: "Client home address",
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: 0,
    enum: [0, 1],
    description: "0 = Male, 1 = Female",
  })
  @IsNumber()
  @IsOptional()
  sex?: number;

  @ApiPropertyOptional({
    example: "Female",
    description: "Gender label (e.g. Male, Female, Other)",
  })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiPropertyOptional({
    example: "ID-9876543",
    description: "Government or national ID number",
  })
  @IsString()
  @IsOptional()
  idNumber?: string;

  @ApiPropertyOptional({
    example: "1990-05-20",
    description: "Date of birth (ISO 8601)",
  })
  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @ApiPropertyOptional({
    example: "John Smith (brother)",
    description: "Emergency contact name and relationship",
  })
  @IsString()
  @IsOptional()
  emergencyContact?: string;

  @ApiPropertyOptional({
    example: "+1-555-0199",
    description: "Emergency contact phone number",
  })
  @IsString()
  @IsOptional()
  emergencyPhone?: string;

  @ApiPropertyOptional({
    example: "Requires wheelchair access",
    description: "Additional notes about the client",
  })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({
    example: "CARES-00123",
    description: "CARES system ID",
  })
  @IsString()
  @IsOptional()
  caresId?: string;

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description: "Shelter ID (internal use; do not send to external APIs)",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
