import { IsString, IsNotEmpty, IsOptional, IsIn } from 'class-validator';

export class AddBedToRoomDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsString()
    @IsOptional()
    @IsIn(['vacant', 'out of order'], { message: 'Status must be either "vacant" or "out of order"' })
    status?: string; // 'vacant' or 'out of order' (default: 'vacant')
}

