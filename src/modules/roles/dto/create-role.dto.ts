import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNotEmpty,
  IsObject,
  ValidateNested,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';

export class PagePermissionDto {
  @ApiProperty({ example: false })
  @IsBoolean()
  add: boolean;

  @ApiProperty({ example: true })
  @IsBoolean()
  view: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  edit: boolean;

  @ApiProperty({ example: false })
  @IsBoolean()
  delete: boolean;
}

export class CreateRoleDto {
  @ApiProperty({ example: 'Manager' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'Can view and manage clients' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    description: 'Map of pageKey -> { add, view, edit, delete }',
    example: { clients: { add: true, view: true, edit: false, delete: false } },
  })
  @IsObject()
  permissions: Record<string, PagePermissionDto>;
}
