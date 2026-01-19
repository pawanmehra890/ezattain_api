import { IsNumber, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class CreateDepartmentDto {
  @IsNumber()
  @IsOptional()
  id?: number;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  createDate?: string;

  @IsString()
  @IsOptional()
  createDateStr?: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsNumber()
  @IsOptional()
  parentId?: number;

  @IsNumber()
  @IsOptional()
  customerId?: number;
}

