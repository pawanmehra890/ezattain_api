import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsEmail, Matches, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CreateShelterDto {
    @ApiPropertyOptional({ example: 'uuid-1234', description: 'If provided, updates an existing shelter instead of creating one' })
    @IsString()
    @IsOptional()
    id?: string;

    @ApiPropertyOptional({ example: 'Downtown Shelter', description: 'Full name of the shelter' })
    @IsString()
    @IsOptional()
    name?: string;

    @ApiPropertyOptional({ example: 'SH01', description: 'Unique short code for the shelter' })
    @IsString()
    @IsOptional()
    code?: string;

    @ApiPropertyOptional({ example: '123 Main St', description: 'Street address' })
    @IsString()
    @IsOptional()
    address?: string;

    @ApiPropertyOptional({ example: 'New York', description: 'City' })
    @IsString()
    @IsOptional()
    city?: string;

    @ApiPropertyOptional({ example: '+1-555-0100', description: 'Contact phone number' })
    @IsString()
    @IsOptional()
    phone?: string;

    @ApiPropertyOptional({ example: '+1', description: 'Phone country code' })
    @IsString()
    @IsOptional()
    @MaxLength(10)
    countryCode?: string;

    @ApiPropertyOptional({ example: 'NY', description: 'State abbreviation' })
    @IsString()
    @IsOptional()
    state?: string;

    @ApiPropertyOptional({ example: 'United States', description: 'Country name' })
    @IsString()
    @IsOptional()
    country?: string;

    @ApiPropertyOptional({ example: 'api-token-xyz', description: 'Integration API token' })
    @IsString()
    @IsOptional()
    token?: string;

    @ApiPropertyOptional({ example: 'CUST-001', description: 'External customer ID' })
    @IsString()
    @IsOptional()
    customerId?: string;

    @ApiPropertyOptional({ example: true, description: 'Whether the shelter is active' })
    @IsBoolean()
    @IsOptional()
    isActive?: boolean;

    @ApiPropertyOptional({ example: 'DHS-9876', description: 'DHS identifier' })
    @IsString()
    @IsOptional()
    dhsid?: string;

    @ApiPropertyOptional({ example: '10001234', description: 'ZIP code or Pincode (3–8 digits)' })
    @IsString()
    @IsOptional()
    @MaxLength(8)
    @Matches(/^\d{3,8}$/, { message: 'Zip Code / Pincode must be between 3 and 8 digits' })
    zipCode?: string;

    @ApiPropertyOptional({ example: 'billing@shelter.org', description: 'Billing contact email' })
    @IsEmail()
    @IsOptional()
    billingEmail?: string;

    @ApiPropertyOptional({ example: 'org-uuid-5678', description: 'Parent organisation ID' })
    @IsString()
    @IsOptional()
    organisationId?: string;

    @ApiPropertyOptional({ example: 'company-uuid-1234', description: 'Company (auth user) ID this shelter belongs to' })
    @IsString()
    @IsOptional()
    companyId?: string;

    @ApiPropertyOptional({ example: 'America/New_York', description: 'IANA timezone for Yunatt attendance punch times' })
    @IsString()
    @IsOptional()
    attendance_timezone?: string;
}
