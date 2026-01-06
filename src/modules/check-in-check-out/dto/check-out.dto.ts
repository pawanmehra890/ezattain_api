import { IsString, IsNotEmpty, IsNumber, IsOptional, IsDateString } from 'class-validator';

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

  @IsOptional()
  @IsDateString()
  attendanceTime?: string; // Optional: Manual date and time (ISO 8601 format, e.g., "2026-01-05T15:30:00Z")
}

