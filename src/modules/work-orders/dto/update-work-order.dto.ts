import { IsString, IsOptional, IsNumber, IsEmail, IsDateString, IsIn, IsBoolean, IsArray } from 'class-validator';

export class UpdateWorkOrderDto {
  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  lastName?: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsNumber()
  @IsOptional()
  floor?: number;

  @IsString()
  @IsOptional()
  roomNo?: string;

  @IsString()
  @IsOptional()
  bedNo?: string;

  @IsString()
  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'urgent'], { message: 'Priority level must be low, medium, high, or urgent' })
  priorityLevel?: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  requestDate?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  workCompletedBy?: string;

  @IsString()
  @IsOptional()
  completedDate?: string;

  @IsBoolean()
  @IsOptional()
  completedWorkInspected?: boolean;

  @IsString()
  @IsOptional()
  completedWorkInspectedDate?: string;

  @IsString()
  @IsOptional()
  @IsIn(['pending', 'in_progress', 'completed', 'cancelled'], { message: 'Status must be pending, in_progress, completed, or cancelled' })
  status?: string;

  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  emails?: string[];
}
