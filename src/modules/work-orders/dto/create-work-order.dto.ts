import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEmail,
  IsDateString,
  IsIn,
  IsArray,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateWorkOrderDto {
  @ApiProperty({ example: "John", description: "First name of the requester" })
  @IsString()
  @IsNotEmpty({ message: "First name is required" })
  firstName: string;

  @ApiProperty({ example: "Doe", description: "Last name of the requester" })
  @IsString()
  @IsNotEmpty({ message: "Last name is required" })
  lastName: string;

  @ApiProperty({
    example: "Fix broken window in Room 101",
    description: "Short title describing the work needed",
  })
  @IsString()
  @IsNotEmpty()
  title: string;

  @ApiPropertyOptional({
    example: 2,
    description: "Floor number where the work is needed",
  })
  @IsNumber()
  @IsOptional()
  floor?: number;

  @ApiPropertyOptional({
    example: "101",
    description: "Room number where the work is needed",
  })
  @IsString()
  @IsOptional()
  roomNo?: string;

  @ApiPropertyOptional({
    example: "A1",
    description: "Bed number if the issue is bed-specific",
  })
  @IsString()
  @IsOptional()
  bedNo?: string;

  @ApiProperty({
    example: "high",
    enum: ["low", "medium", "high", "urgent"],
    description: "Priority level of the work order",
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(["low", "medium", "high", "urgent"], {
    message: "Priority level must be low, medium, high, or urgent",
  })
  priorityLevel: string;

  @ApiPropertyOptional({
    example: "category-uuid-1234",
    description: "Work order category ID",
  })
  @IsString()
  @IsOptional()
  categoryId?: string;

  @ApiProperty({
    example: "2024-06-15",
    description: "Date the work was requested (ISO 8601)",
  })
  @IsDateString()
  @IsNotEmpty()
  requestDate: string;

  @ApiPropertyOptional({
    example: "Window on east wall is cracked and needs replacement.",
    description: "Detailed description of the work required",
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: ["manager@shelter.org", "maintenance@shelter.org"],
    description: "Email addresses to notify when the work order is created",
  })
  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  emails?: string[];

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description:
      "Shelter (facility) ID — overrides the shelterId from the JWT token",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
