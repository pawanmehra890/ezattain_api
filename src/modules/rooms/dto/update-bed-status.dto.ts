import { IsString, IsNotEmpty, IsBoolean } from 'class-validator';

export class UpdateBedStatusDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsBoolean()
    @IsNotEmpty()
    isActive: boolean;
}

