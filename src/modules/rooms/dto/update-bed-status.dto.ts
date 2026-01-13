import { IsString, IsNotEmpty, IsIn } from 'class-validator';

export class UpdateBedStatusDto {
    @IsString()
    @IsNotEmpty()
    bedNumber: string;

    @IsString()
    @IsNotEmpty()
    @IsIn(['vacant', 'out of order'], { message: 'Status must be either "vacant" or "out of order"' })
    status: string; // 'vacant' or 'out of order'
}

