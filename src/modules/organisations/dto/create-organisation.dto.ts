import { IsString, IsOptional, IsBoolean } from 'class-validator';

export class CreateOrganisationDto {
    @IsString()
    name: string;

    @IsOptional()
    @IsString()
    country?: string;

    @IsOptional()
    @IsString()
    state?: string;

    @IsOptional()
    @IsString()
    logo?: string;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}
