import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class CreateShelterDto {
    // Optional: if provided, API will UPDATE this shelter instead of creating new
    @IsString()
    @IsOptional()
    id?: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsNotEmpty()
    code: string;

    @IsString()
    @IsOptional()
    address?: string;

    @IsString()
    @IsOptional()
    city?: string;

    @IsString()
    @IsOptional()
    phone?: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean; // true = active, false = inactive
}

