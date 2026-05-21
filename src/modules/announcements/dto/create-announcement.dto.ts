import { IsString, IsNotEmpty, IsArray, IsEmail, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

    @ApiPropertyOptional({ example: 'shelter-uuid-1234', description: 'Shelter (facility) ID — overrides the shelterId from the JWT token' })
    @IsString()
    @IsOptional()
    shelterId?: string;
}
