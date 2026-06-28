import { IsString, IsNotEmpty, IsOptional, IsEnum, IsBoolean } from 'class-validator';
import { AccessType } from '../entities/menu.entity';

export class CreateMenuDto {
  @IsString()
  @IsNotEmpty()
  menuCode: string;

  @IsString()
  @IsNotEmpty()
  menuLabel: string;

  @IsString()
  @IsNotEmpty()
  menuSlug: string;

  @IsString()
  @IsOptional()
  menuIcon?: string;

  @IsEnum(AccessType)
  @IsOptional()
  accessType?: AccessType;

  @IsString()
  @IsOptional()
  parentId?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  afterMenuId?: string;
}
