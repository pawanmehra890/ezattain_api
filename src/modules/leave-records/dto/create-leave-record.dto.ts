import {
  IsNumber,
  IsString,
  IsOptional,
  IsNotEmpty,
  IsBoolean,
  IsArray,
} from "class-validator";

export class CreateLeaveRecordDto {
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @IsNumber()
  @IsOptional()
  staffId?: number;

  @IsString()
  @IsOptional()
  oddNumbers?: string;

  @IsNumber()
  @IsOptional()
  genre?: number;

  @IsString()
  @IsOptional()
  typeId?: string;

  @IsString()
  @IsOptional()
  typeName?: string;

  @IsNumber()
  @IsOptional()
  startTime?: number;

  @IsString()
  @IsOptional()
  startTimeStr?: string;

  @IsNumber()
  @IsOptional()
  endTime?: number;

  @IsString()
  @IsOptional()
  endTimeStr?: string;

  @IsNumber()
  @IsOptional()
  day?: number;

  @IsNumber()
  @IsOptional()
  hour?: number;

  @IsNumber()
  @IsOptional()
  minute?: number;

  @IsString()
  @IsOptional()
  reason?: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsNumber()
  @IsOptional()
  passed?: number;

  @IsNumber()
  @IsOptional()
  approveId?: number;

  @IsNumber()
  @IsOptional()
  approveTime?: number;

  @IsString()
  @IsOptional()
  inLongitude?: string;

  @IsString()
  @IsOptional()
  inLatitude?: string;

  @IsString()
  @IsOptional()
  inAddress?: string;

  @IsString()
  @IsOptional()
  outLongitude?: string;

  @IsString()
  @IsOptional()
  outLatitude?: string;

  @IsString()
  @IsOptional()
  outAddress?: string;

  @IsNumber()
  @IsOptional()
  gmtCreate?: number;

  @IsNumber()
  @IsOptional()
  gmtModified?: number;

  @IsNumber()
  @IsOptional()
  customerId?: number;

  @IsString()
  @IsOptional()
  staffIds?: string;

  @IsString()
  @IsOptional()
  staffName?: string;

  @IsString()
  @IsOptional()
  staffNumber?: string;

  @IsString()
  @IsOptional()
  approveName?: string;

  @IsString()
  @IsOptional()
  approveTimeStr?: string;

  @IsArray()
  @IsOptional()
  processDtos?: any[];

  @IsBoolean()
  @IsOptional()
  rightGenre?: boolean;

  @IsBoolean()
  @IsOptional()
  rightTime?: boolean;
}
