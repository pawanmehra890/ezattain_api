import { IsString, IsNotEmpty, IsNumber, IsArray, ValidateNested, IsOptional, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class BedDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsBoolean()
    @IsOptional()
    isActive?: boolean;
}

export class CreateRoomWithBedDto {
    @IsString()
    @IsNotEmpty()
    roomNumber: string;

    @IsNumber()
    @IsNotEmpty()
    floor: number;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BedDto)
    beds: BedDto[];
}

