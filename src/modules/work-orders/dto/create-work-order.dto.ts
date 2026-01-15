import { IsString, IsNotEmpty, IsOptional, IsNumber, IsEmail, IsDateString, IsIn, IsBoolean } from 'class-validator';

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

  @IsDateString()
  @IsNotEmpty()
  requestDate: string;

  @IsString()
  @IsOptional()
  description?: string;
}
