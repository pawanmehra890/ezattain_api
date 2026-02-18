import { IsString, IsNotEmpty, IsEmail, IsOptional, MinLength, IsNumber, IsIn } from 'class-validator';

export class CreateEmployeeDto {
    @IsString()
    @IsNotEmpty()
    fullName: string;

    @IsEmail()
    @IsNotEmpty()
    email: string;

    @IsString()
    @IsNotEmpty()
    phone: string;

    @IsString()
    @IsOptional()
    department?: string;

    @IsNumber()
    @IsOptional()
    @IsIn([0, 1], { message: 'Sex must be 0 (male) or 1 (female)' })
    sex?: number; // 0 for male, 1 for female (same format as live server)

    // Note: facilityId is NOT in DTO - it comes from token and is handled separately

    @IsString()
    @IsOptional()
    status?: string; // 'active' or 'inactive'

    @IsString()
    @IsNotEmpty()
    @MinLength(6, { message: 'Password must be at least 6 characters long' })
    password: string;
}

