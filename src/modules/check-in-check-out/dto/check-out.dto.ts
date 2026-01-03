import { IsString, IsNotEmpty, IsNumber } from 'class-validator';

export class CheckOutDto {
  @IsString()
  @IsNotEmpty()
  roomNumber: string;

  @IsString()
  @IsNotEmpty()
  bedNumber: string;

  @IsNumber()
  @IsNotEmpty()
  enrollId: number;
}

