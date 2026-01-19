import { IsEmail, IsOptional, IsBoolean, IsString } from 'class-validator';

export class UpdateWorkOrderEmailDto {
    @IsEmail()
    @IsOptional()
    email?: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;

    @IsString()
    @IsOptional()
    name?: string;

    @IsString()
    @IsOptional()
    categoryId?: string;
}
