import { IsString, IsNotEmpty, IsEmail, IsOptional, MinLength, IsNumber, IsIn, Matches } from 'class-validator';

export class CreateEmployeeDto {
    @IsString()
    @IsNotEmpty()
    fullName: string;

    @IsEmail()
    @IsNotEmpty()
    email: string;

    @IsString()
    @IsNotEmpty()
    @Matches(/^\d{10}$/, { message: 'Phone number must be exactly 10 digits' })
    phone: string;

    @IsString()
    @IsOptional()
    department?: string;

    @IsNumber()
    @IsOptional()
    @IsIn([0, 1], { message: 'Sex must be 0 (male) or 1 (female)' })
    sex?: number; // 0 for male, 1 for female (same format as live server)

    // Note: shelterId is NOT in DTO - it comes from token and is handled separately

    @IsString()
    @IsOptional()
    status?: string; // 'active' or 'inactive'

    @IsString()
    @IsNotEmpty()
    @MinLength(6, { message: 'Password must be at least 6 characters long' })
    password: string;
}

