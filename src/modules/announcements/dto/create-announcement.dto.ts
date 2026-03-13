import { IsString, IsNotEmpty, IsArray, IsEmail } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateAnnouncementDto {
    @ApiProperty({ example: 'Shelter closed this Sunday', description: 'Email subject line' })
    @IsString()
    @IsNotEmpty()
    subject: string;

    @ApiProperty({ example: 'The shelter will be closed for maintenance on Sunday 20th.', description: 'Body of the announcement email' })
    @IsString()
    @IsNotEmpty()
    message: string;

    @ApiProperty({ example: ['staff@shelter.org', 'manager@shelter.org'], description: 'Recipient email addresses', isArray: true, type: String })
    @IsArray()
    @IsEmail({}, { each: true })
    @IsNotEmpty()
    emails: string[];
}
