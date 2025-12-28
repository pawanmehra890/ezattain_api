import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateDepartmentDto } from './create-department.dto';

export class BulkCreateDepartmentDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDepartmentDto)
  rows: CreateDepartmentDto[];
}

