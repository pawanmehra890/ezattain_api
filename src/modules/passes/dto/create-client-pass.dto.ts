import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
} from "class-validator";
import { ApiPropertyOptional, ApiProperty } from "@nestjs/swagger";

export class CreateClientPassDto {
  @ApiPropertyOptional({
    example: "697730c700daf285453bc669",
    description: "Client MongoDB _id (optional if enrollId provided)",
  })
  @IsString()
  @IsOptional()
  clientId?: string;

  @ApiPropertyOptional({
    example: 1001,
    description: "Client enroll ID (preferred – avoids client lookup)",
  })
  @IsNumber()
  @IsOptional()
  enrollId?: number;

  @ApiProperty({
    example: "2025-02-02",
    description: "Pass start date (YYYY-MM-DD)",
  })
  @IsDateString()
  @IsNotEmpty({ message: "Start date is required" })
  startDate: string;

  @ApiProperty({
    example: "09:00",
    description: "Pass start time in 24h HH:mm format",
  })
  @IsString()
  @IsNotEmpty({ message: "Start time is required" })
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: "Start time must be in HH:mm format (e.g. 09:00)",
  })
  startTime: string;

  @ApiProperty({
    example: "2025-02-10",
    description: "Pass end date (YYYY-MM-DD)",
  })
  @IsDateString()
  @IsNotEmpty({ message: "End date is required" })
  endDate: string;

  @ApiProperty({
    example: "18:00",
    description: "Pass end time in 24h HH:mm format",
  })
  @IsString()
  @IsNotEmpty({ message: "End time is required" })
  @Matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: "End time must be in HH:mm format (e.g. 18:00)",
  })
  endTime: string;
}
