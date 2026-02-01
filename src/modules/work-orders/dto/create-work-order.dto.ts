import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEmail, IsDateString, IsIn, IsBoolean, IsArray } from 'class-validator';

export class CreateWorkOrderDto {
  @IsString()
  @IsNotEmpty({ message: 'First name is required' })
  firstName: string;

  @IsString()
  @IsNotEmpty({ message: 'Last name is required' })
  lastName: string;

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
