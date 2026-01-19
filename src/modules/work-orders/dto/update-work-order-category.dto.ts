import { IsString, IsOptional, IsBoolean } from 'class-validator';

export class UpdateWorkOrderCategoryDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
