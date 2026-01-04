import { IsString, IsNumber, IsNotEmpty, IsArray, IsOptional } from 'class-validator';

export class AddDeviceDto {
  @IsString()
  @IsNotEmpty()
  series: string;

  @IsNumber()
  @IsNotEmpty()
  type: number;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsArray()
  @IsNumber({}, { each: true })
  @IsNotEmpty()
  departmentIds: number[];

  @IsString()
  @IsOptional()
  modelname?: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  machineType?: string; // Type/category of machine (e.g., "entry", "exit", "main")

  @IsString()
  @IsOptional()
  machineFor?: string; // What the machine is used for (e.g., "client", "staff", "visitor")
}

