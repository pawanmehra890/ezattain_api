import { IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString, Matches } from 'class-validator';

export class CreateClientPassDto {
  /** Client MongoDB _id – optional if enrollId is provided. */
  @IsString()
  @IsOptional()
  clientId?: string;

  /** EnrollId (from attendance/users) – use this to avoid client lookup; pass and attendance matched by enrollId. */
  @IsNumber()
  @IsOptional()
  enrollId?: number;

  /** Start date, e.g. "2025-02-02" */
  @IsDateString()
  @IsNotEmpty({ message: 'Start date is required' })
  startDate: string;

  /** Start time in 24h format, e.g. "09:00" (9 AM) */
  @IsString()
  @IsNotEmpty({ message: 'Start time is required' })
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: 'Start time must be in HH:mm format (e.g. 09:00, 10:00)',
  })
  startTime: string;

  /** End date, e.g. "2025-02-10" */
  @IsDateString()
  @IsNotEmpty({ message: 'End date is required' })
  endDate: string;

  /** End time in 24h format, e.g. "10:00" (10 AM) */
  @IsString()
  @IsNotEmpty({ message: 'End time is required' })
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: 'End time must be in HH:mm format (e.g. 09:00, 10:00)',
  })
  endTime: string;
}
