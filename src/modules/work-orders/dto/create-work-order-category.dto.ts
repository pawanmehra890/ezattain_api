import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateWorkOrderCategoryDto {
  @ApiProperty({ example: 'Plumbing', description: 'Category name' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: true, description: 'Whether this category is active (default: true)' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
