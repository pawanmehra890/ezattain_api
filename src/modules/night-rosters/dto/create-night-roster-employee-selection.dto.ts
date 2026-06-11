import {
  IsOptional,
  IsString,
  IsUUID,
  IsObject,
  IsBoolean,
} from "class-validator";

export class CreateNightRosterEmployeeSelectionDto {
  @IsUUID()
  employeeId: string;

  @IsString()
  keyName: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  confirmed?: boolean;
}
