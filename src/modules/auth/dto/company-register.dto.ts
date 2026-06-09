import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export class CompanyRegisterDto {
  @ApiProperty({ example: "John" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @ApiProperty({ example: "Doe" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ example: "company@example.com" })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: "5550100123",
    description: "Local mobile number digits (without country code)",
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  mobileNumber: string;

  @ApiPropertyOptional({ example: "+1", description: "Mobile country code" })
  @IsString()
  @IsOptional()
  @MaxLength(10)
  countryCode?: string;

  @ApiProperty({ example: "Acme Corp" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  companyName: string;

  @ApiProperty({ example: "123 Main St, Suite 100" })
  @IsString()
  @IsNotEmpty()
  companyAddress: string;

  @ApiProperty({ example: "United States" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country: string;

  @ApiProperty({ example: "California" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  state: string;

  @ApiProperty({ example: "Los Angeles" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;
}
