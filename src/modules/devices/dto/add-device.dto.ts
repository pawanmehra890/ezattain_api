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
}

