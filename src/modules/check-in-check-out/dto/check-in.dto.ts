import { IsString, IsNotEmpty, IsNumber } from 'class-validator';

export class CheckInDto {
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

