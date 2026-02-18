import { IsString, IsNumber, IsArray, IsOptional, IsNotEmpty } from 'class-validator';

export class UpdateDeviceDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsNumber()
  @IsOptional()
  type?: number;

  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  departmentIds?: number[];

  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  staffIds?: number[];

  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  spstaffIds?: number[];

  @IsString()
  @IsOptional()
  modelname?: string;

  @IsString()
  @IsOptional()
  ip?: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  machineType?: string; // Type/category of machine (e.g., "arrival", "departure")

  @IsString()
  @IsOptional()
  machineFor?: string; // What the machine is used for (e.g., "client", "staff", "visitor")

  @IsString()
  @IsOptional()
  facilityId?: string; // Allow admin to change facility assignment

  @IsString()
  @IsOptional()
  series?: string; // Allow admin to update device series
}

