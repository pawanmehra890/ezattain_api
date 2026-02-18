import { IsNumber, IsString, IsOptional, IsNotEmpty, IsBoolean } from 'class-validator';

export class CreateUserDto {
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @IsString()
  @IsOptional()
  enrollId?: string;

  @IsString()
  @IsOptional()
  staffNumber?: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  idNumber?: string;

  @IsString()
  @IsOptional()
  icCard?: string;

  @IsString()
  @IsOptional()
  mobile?: string;

  @IsString()
  @IsOptional()
  punchPwd?: string;

  @IsNumber()
  @IsOptional()
  departmentId?: number;

  @IsString()
  @IsOptional()
  staffTypeId?: string;

  @IsString()
  @IsOptional()
  staffType?: string;

  @IsString()
  @IsOptional()
  staffDate?: string;

  @IsString()
  @IsOptional()
  staffDateStr?: string;

  @IsNumber()
  @IsOptional()
  staffStatus?: number;

  @IsString()
  @IsOptional()
  sex?: string;

  @IsString()
  @IsOptional()
  stationId?: string;

  @IsString()
  @IsOptional()
  station?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  degreeId?: string;

  @IsString()
  @IsOptional()
  degree?: string;

  @IsString()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsBoolean()
  @IsOptional()
  appLogin?: boolean;

  @IsBoolean()
  @IsOptional()
  punch?: boolean;

  @IsBoolean()
  @IsOptional()
  senior?: boolean;

  @IsBoolean()
  @IsOptional()
  admin?: boolean;

  @IsBoolean()
  @IsOptional()
  superAdmin?: boolean;

  @IsString()
  @IsOptional()
  adminRemark?: string;

  @IsBoolean()
  @IsOptional()
  leave?: boolean;

  @IsString()
  @IsOptional()
  leaveType?: string;

  @IsString()
  @IsOptional()
  leaveDate?: string;

  @IsString()
  @IsOptional()
  leaveDateStr?: string;

  @IsString()
  @IsOptional()
  leaveReason?: string;

  @IsString()
  @IsOptional()
  photo?: string;

  @IsNumber()
  @IsOptional()
  customerId?: number;

  @IsString()
  @IsOptional()
  remark?: string;

  @IsString()
  @IsOptional()
  caresId?: string;

  @IsString()
  @IsOptional()
  facilityId?: string;

  @IsString()
  @IsOptional()
  createdByEmployeeId?: string;
}

