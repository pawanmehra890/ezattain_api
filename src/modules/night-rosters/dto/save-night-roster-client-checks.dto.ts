import {
  IsUUID,
  IsArray,
  ValidateNested,
  IsBoolean,
  IsInt,
  IsString,
  IsOptional,
} from "class-validator";
import { Type } from "class-transformer";

export class ClientCheckItemDto {
  @IsInt()
  enrollId: number;

  @IsOptional()
  @IsString()
  clientName?: string;

  @IsBoolean()
  checked: boolean;
}

export class SaveNightRosterClientChecksDto {
  @IsUUID()
  shelterId: string;

  @IsOptional()
  @IsString()
  date?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ClientCheckItemDto)
  checks: ClientCheckItemDto[];
}
