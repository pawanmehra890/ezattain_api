import { IsString, IsArray, IsEmail, IsOptional } from 'class-validator';

export class UpdateAnnouncementDto {
    @IsString()
    @IsOptional()
    subject?: string;

    @IsString()
    @IsOptional()
    message?: string;

    @IsArray()
    @IsEmail({}, { each: true })
    @IsOptional()
    emails?: string[];
}
