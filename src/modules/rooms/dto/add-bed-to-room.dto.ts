import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class AddBedToRoomDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

