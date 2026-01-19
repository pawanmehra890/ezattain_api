import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEmail, IsDateString, IsIn, IsBoolean, IsArray } from 'class-validator';

export class CreateWorkOrderDto {
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  requesterName: string;

  @IsString()
  @IsNotEmpty()
  title: string;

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
  @IsNotEmpty()
  @IsIn(['low', 'medium', 'high', 'urgent'], { message: 'Priority level must be low, medium, high, or urgent' })
  priorityLevel: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsDateString()
  @IsNotEmpty()
  requestDate: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  emails?: string[];
}
