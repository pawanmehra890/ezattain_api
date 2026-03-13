import { IsString, IsNotEmpty, IsNumber } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRoomDto {
    @ApiProperty({ example: '101', description: 'Room number identifier' })
    @IsString()
    @IsNotEmpty()
    roomNumber: string;

    @ApiProperty({ example: 1, description: 'Floor number the room is on' })
    @IsNumber()
    @IsNotEmpty()
    floor: number;
}
