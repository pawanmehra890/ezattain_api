import { IsString, IsNotEmpty, IsArray, IsEmail, IsOptional, IsBoolean, MaxLength, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateAnnouncementDto {
    @ApiProperty({ example: 'Shelter closed this Sunday', description: 'Email subject line' })
    @IsString()
    @IsNotEmpty()
    subject: string;

    @ApiProperty({ example: 'The shelter will be closed for maintenance on Sunday 20th.', description: 'Body of the announcement email' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(120)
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

    @ApiPropertyOptional({ example: true, description: 'Send announcement via email' })
    @IsBoolean()
    @IsOptional()
    sendEmail?: boolean;

    @ApiPropertyOptional({ example: false, description: 'Send announcement via SMS' })
    @IsBoolean()
    @IsOptional()
    sendSms?: boolean;

    @ApiPropertyOptional({ example: ['+15550100', '+919012927368'], description: 'Recipient phone numbers for SMS (E.164 or local format)', isArray: true, type: String })
    @ValidateIf((o) => o.sendSms === true)
    @IsArray()
    @IsString({ each: true })
    @IsOptional()
    phones?: string[];
}
