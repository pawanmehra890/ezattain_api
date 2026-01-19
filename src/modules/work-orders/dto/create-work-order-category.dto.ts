import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

export class CreateWorkOrderCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
