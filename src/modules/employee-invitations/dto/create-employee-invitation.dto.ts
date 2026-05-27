import { IsString, IsNotEmpty, IsEmail, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateEmployeeInvitationDto {
    @ApiProperty({ example: 'John', description: 'First name of the employee' })
    @IsString()
    @IsNotEmpty()
    firstName: string;

    @ApiProperty({ example: 'Doe', description: 'Last name of the employee' })
    @IsString()
    @IsNotEmpty()
    lastName: string;

    @ApiProperty({ example: 'john.doe@example.com', description: 'Employee email address to receive the invitation' })
    @IsEmail()
    @IsNotEmpty()
    email: string;

    @ApiPropertyOptional({ example: 'shelter-uuid-1234', description: 'Shelter (facility) ID' })
    @IsString()
    @IsOptional()
    shelterId?: string;
}
