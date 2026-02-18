import { IsNumber, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class CreateAttendanceDto {
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @IsNumber()
  @IsNotEmpty()
  staffId: number;

  @IsString()
  @IsNotEmpty()
  staffNumber: string;

  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @IsString()
  @IsNotEmpty()
  staffName: string;

  @IsNumber()
  @IsOptional()
  type?: number;

  @IsString()
  @IsOptional()
  supplementId?: string;

  @IsNumber()
  @IsOptional()
  arriveTime?: number;

  @IsString()
  @IsOptional()
  arriveTimeStr?: string;

  @IsString()
  @IsOptional()
  series?: string;

  @IsNumber()
  @IsOptional()
  mode?: number;

  @IsNumber()
  @IsOptional()
  inout?: number;

  @IsNumber()
  @IsOptional()
  event?: number;

  @IsString()
  @IsOptional()
  checkpointId?: string;

  @IsString()
  @IsOptional()
  longitude?: string;

  @IsString()
  @IsOptional()
  latitude?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsNumber()
  @IsOptional()
  customerId?: number;

  @IsString()
  @IsOptional()
  logimage?: string;

  @IsNumber()
  @IsOptional()
  temperature?: number;

  @IsString()
  @IsOptional()
  temperatureFah?: string;

  @IsNumber()
  @IsOptional()
  deptId?: number;

  @IsString()
  @IsOptional()
  deptName?: string;

  @IsString()
  @IsOptional()
  facilityId?: string;
}

