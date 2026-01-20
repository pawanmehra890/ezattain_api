import { IsString, IsNotEmpty, IsArray, IsEmail } from 'class-validator';

export class CreateAnnouncementDto {
    @IsString()
    @IsNotEmpty()
    subject: string;

    @IsString()
    @IsNotEmpty()
    message: string;

    @IsArray()
    @IsEmail({}, { each: true })
    @IsNotEmpty()
    emails: string[];
}
