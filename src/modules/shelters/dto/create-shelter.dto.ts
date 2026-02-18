import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsEmail } from 'class-validator';

export class CreateFacilityDto {
    // Optional: if provided, API will UPDATE this facility instead of creating new
    @IsString()
    @IsOptional()
    id?: string;

    @IsString()
    @IsOptional()
    name?: string;

    @IsString()
    @IsOptional()
    code?: string;

    @IsString()
    @IsOptional()
    address?: string;

    @IsString()
    @IsOptional()
    city?: string;

    @IsString()
    @IsOptional()
    phone?: string;

    @IsString()
    @IsOptional()
    state?: string;

    @IsString()
    @IsOptional()
    token?: string;

    @IsString()
    @IsOptional()
    customerId?: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean; // true = active, false = inactive

    @IsString()
    @IsOptional()
    dhsid?: string;

    @IsString()
    @IsOptional()
    zipCode?: string;

    @IsEmail()
    @IsOptional()
    billingEmail?: string;

    @IsString()
    @IsOptional()
    organisationId?: string;
}

