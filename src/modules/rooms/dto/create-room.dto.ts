import { IsString, IsNotEmpty, IsNumber } from 'class-validator';

export class CreateRoomDto {
    @IsString()
    @IsNotEmpty()
    roomNumber: string;

    @IsNumber()
    @IsNotEmpty()
    floor: number;
}

