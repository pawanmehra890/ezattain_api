import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsDateString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CheckOutDto {
  @ApiProperty({ example: "101", description: "Room number for check-out" })
  @IsString()
  @IsNotEmpty()
  roomNumber: string;

  @ApiProperty({ example: "A1", description: "Bed number for check-out" })
  @IsString()
  @IsNotEmpty()
  bedNumber: string;

  @ApiProperty({
    example: 1001,
    description: "Enroll ID of the client checking out",
  })
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @ApiPropertyOptional({
    example: "2026-01-05T18:00:00Z",
    description:
      "Optional manual departure timestamp (ISO 8601). Defaults to current time.",
  })
  @IsOptional()
  @IsDateString()
  attendanceTime?: string;

  @ApiPropertyOptional({
    example: 330,
    description:
      "UTC offset in minutes from browser (positive = ahead of UTC, e.g. IST=330, EST=-300)",
  })
  @IsOptional()
  tzOffsetMinutes?: number;

  @ApiPropertyOptional({
    example: "uuid",
    description:
      "Shelter/facility ID (required for admin/company when not in token)",
  })
  @IsOptional()
  @IsString()
  shelterId?: string;
}
