import { IsString, IsNotEmpty, IsOptional, IsBoolean } from 'class-validator';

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

  @IsString()
  @IsOptional()
  accessType?: string;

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
