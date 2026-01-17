import { IsString, IsNotEmpty, IsNumber, IsArray, ValidateNested, IsOptional, IsIn, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';

export class BedDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsString()
    @IsOptional()
    @IsIn(['vacant', 'out of order'], { message: 'Status must be either "vacant" or "out of order"' })
    status?: string; // 'vacant' or 'out of order' (default: 'vacant')
}

export class CreateRoomWithBedDto {
    @IsString()
    @IsNotEmpty()
    roomNumber: string;

    @IsNumber()
    @IsNotEmpty()
    floor: number;

    @IsArray()
    @ArrayMinSize(1, { message: 'At least one bed is required' })
    @ValidateNested({ each: true })
    @Type(() => BedDto)
    beds: BedDto[];
}

