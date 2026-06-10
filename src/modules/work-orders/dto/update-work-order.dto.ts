import {
  IsString,
  IsOptional,
  IsNumber,
  IsEmail,
  IsDateString,
  IsIn,
  IsBoolean,
  IsArray,
} from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateWorkOrderDto {
  @ApiPropertyOptional({
    example: "requester@shelter.org",
    description: "Email of the requester",
  })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: "John", description: "Updated first name" })
  @IsString()
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional({ example: "Doe", description: "Updated last name" })
  @IsString()
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional({
    example: "Replace broken window latch",
    description: "Updated title",
  })
  @IsString()
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ example: 2, description: "Updated floor number" })
  @IsNumber()
  @IsOptional()
  floor?: number;

  @ApiPropertyOptional({ example: "101", description: "Updated room number" })
  @IsString()
  @IsOptional()
  roomNo?: string;

  @ApiPropertyOptional({ example: "A1", description: "Updated bed number" })
  @IsString()
  @IsOptional()
  bedNo?: string;

  @ApiPropertyOptional({
    example: "medium",
    enum: ["low", "medium", "high", "urgent"],
  })
  @IsString()
  @IsOptional()
  @IsIn(["low", "medium", "high", "urgent"], {
    message: "Priority level must be low, medium, high, or urgent",
  })
  priorityLevel?: string;

  @ApiPropertyOptional({
    example: "category-uuid-1234",
    description: "Category ID",
  })
  @IsString()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    example: "2024-06-15",
    description: "Updated request date (ISO 8601)",
  })
  @IsString()
  @IsOptional()
  requestDate?: string;

  @ApiPropertyOptional({ example: "Updated description of work needed." })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    example: "employee-uuid-5678",
    description: "Employee ID who completed the work",
  })
  @IsString()
  @IsOptional()
  workCompletedBy?: string;

  @ApiPropertyOptional({
    example: "2024-06-20",
    description: "Date the work was completed (ISO 8601)",
  })
  @IsString()
  @IsOptional()
  completedDate?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether the completed work was inspected and approved",
  })
  @IsBoolean()
  @IsOptional()
  completedWorkInspected?: boolean;

  @ApiPropertyOptional({
    example: "2024-06-21",
    description: "Date the completed work was inspected",
  })
  @IsString()
  @IsOptional()
  completedWorkInspectedDate?: string;

  @ApiPropertyOptional({
    example: "in_progress",
    enum: ["pending", "in_progress", "completed", "cancelled"],
  })
  @IsString()
  @IsOptional()
  @IsIn(["pending", "in_progress", "completed", "cancelled"], {
    message: "Status must be pending, in_progress, completed, or cancelled",
  })
  status?: string;

  @ApiPropertyOptional({
    example: ["manager@shelter.org"],
    description: "Updated notification email list",
  })
  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  emails?: string[];
}
