import { IsArray, IsNumber, IsString, IsUUID, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class ReorderMenuItemDto {
  @IsString()
  @IsUUID()
  id: string;

  @IsNumber()
  order: number;
}

export class ReorderMenusDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderMenuItemDto)
  items: ReorderMenuItemDto[];
}
