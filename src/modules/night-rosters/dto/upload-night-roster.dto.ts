import { IsString, IsNotEmpty, IsOptional, IsUUID } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UploadNightRosterDto {
  @ApiProperty({
    example: "data:application/pdf;base64,JVBERi0xLjQK...",
    description:
      "Base64-encoded PDF string (with or without the data URL prefix)",
    required: false,
  })
  @IsString()
  @IsOptional()
  file?: string;

  @ApiProperty({
    example: "roster-june-2026.pdf",
    description: "Original name of the PDF file",
    required: false,
  })
  @IsString()
  @IsOptional()
  fileName?: string;

  @ApiProperty({
    example: "550e8400-e29b-41d4-a716-446655440000",
    description: "The ID of the daily roster row being uploaded",
    required: true,
  })
  @IsUUID()
  @IsNotEmpty()
  dailyRosterId: string;

  @ApiProperty({
    example: "John Doe",
    description: "Optional staff member who downloaded/uploaded the roster",
    required: false,
  })
  @IsString()
  @IsOptional()
  staffName?: string;

  @ApiProperty({
    example: "Supervisor Jane",
    description: "Optional supervisor name chosen from dropdown",
    required: false,
  })
  @IsString()
  @IsOptional()
  supervisorName?: string;
}
