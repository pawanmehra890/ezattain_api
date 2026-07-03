import {
  IsNumber,
  IsString,
  IsOptional,
  IsNotEmpty,
  IsBoolean,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateUserDto {
  @ApiProperty({
    example: 1001,
    description: "Unique numeric user ID (from attendance device)",
  })
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @ApiPropertyOptional({
    example: "1001",
    description: "Enroll ID string used for device check-in",
  })
  @IsString()
  @IsOptional()
  enrollId?: string;

  @ApiPropertyOptional({ example: "STF-0042", description: "Staff number" })
  @IsString()
  @IsOptional()
  staffNumber?: string;

  @ApiProperty({ example: "John Doe", description: "Full name of the client" })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({
    example: "ID-9876",
    description: "Government ID number",
  })
  @IsString()
  @IsOptional()
  idNumber?: string;

  @ApiPropertyOptional({ example: "CARD-001", description: "IC card number" })
  @IsString()
  @IsOptional()
  icCard?: string;

  @ApiPropertyOptional({ example: "+1-555-0100", description: "Mobile number" })
  @IsString()
  @IsOptional()
  mobile?: string;

  @ApiPropertyOptional({
    example: "1234",
    description: "Punch/PIN password for attendance device",
  })
  @IsString()
  @IsOptional()
  punchPwd?: string;

  @ApiPropertyOptional({ example: 3, description: "Department ID" })
  @IsNumber()
  @IsOptional()
  departmentId?: number;

  @ApiPropertyOptional({ example: "1", description: "Staff type ID" })
  @IsString()
  @IsOptional()
  staffTypeId?: string;

  @ApiPropertyOptional({
    example: "Full-time",
    description: "Staff type label",
  })
  @IsString()
  @IsOptional()
  staffType?: string;

  @ApiPropertyOptional({
    example: "2024-01-01",
    description: "Staff start date",
  })
  @IsString()
  @IsOptional()
  staffDate?: string;

  @ApiPropertyOptional({
    example: "2024-01-01",
    description: "Staff start date (string format)",
  })
  @IsString()
  @IsOptional()
  staffDateStr?: string;

  @ApiPropertyOptional({ example: 1, description: "Staff status code" })
  @IsNumber()
  @IsOptional()
  staffStatus?: number;

  @ApiPropertyOptional({ example: "M", description: "Sex – M or F" })
  @IsString()
  @IsOptional()
  sex?: string;

  @ApiPropertyOptional({ example: "station-1", description: "Station ID" })
  @IsString()
  @IsOptional()
  stationId?: string;

  @ApiPropertyOptional({ example: "Main Station", description: "Station name" })
  @IsString()
  @IsOptional()
  station?: string;

  @ApiPropertyOptional({ example: "123 Main St", description: "Address" })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: "deg-1", description: "Degree ID" })
  @IsString()
  @IsOptional()
  degreeId?: string;

  @ApiPropertyOptional({ example: "Bachelor's", description: "Degree label" })
  @IsString()
  @IsOptional()
  degree?: string;

  @ApiPropertyOptional({
    example: "john@example.com",
    description: "Email address",
  })
  @IsString()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: "+1-555-0100", description: "Phone number" })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Whether app login is enabled",
  })
  @IsBoolean()
  @IsOptional()
  appLogin?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: "Whether punch is enabled",
  })
  @IsBoolean()
  @IsOptional()
  punch?: boolean;

  @ApiPropertyOptional({ example: false, description: "Senior flag" })
  @IsBoolean()
  @IsOptional()
  senior?: boolean;

  @ApiPropertyOptional({ example: false, description: "Admin flag" })
  @IsBoolean()
  @IsOptional()
  admin?: boolean;

  @ApiPropertyOptional({ example: false, description: "Super admin flag" })
  @IsBoolean()
  @IsOptional()
  superAdmin?: boolean;

  @ApiPropertyOptional({
    example: "No special remarks",
    description: "Admin remark",
  })
  @IsString()
  @IsOptional()
  adminRemark?: string;

  @ApiPropertyOptional({
    example: false,
    description: "Whether the user is on leave",
  })
  @IsBoolean()
  @IsOptional()
  leave?: boolean;

  @ApiPropertyOptional({ example: "Annual", description: "Leave type" })
  @IsString()
  @IsOptional()
  leaveType?: string;

  @ApiPropertyOptional({
    example: "2024-06-01",
    description: "Leave start date",
  })
  @IsString()
  @IsOptional()
  leaveDate?: string;

  @ApiPropertyOptional({
    example: "2024-06-01",
    description: "Leave start date (string format)",
  })
  @IsString()
  @IsOptional()
  leaveDateStr?: string;

  @ApiPropertyOptional({
    example: "Medical leave",
    description: "Leave reason",
  })
  @IsString()
  @IsOptional()
  leaveReason?: string;

  @ApiPropertyOptional({
    example: "data:image/png;base64,...",
    description: "Base64-encoded photo",
  })
  @IsString()
  @IsOptional()
  photo?: string;

  @ApiPropertyOptional({ example: 42, description: "Customer ID (numeric)" })
  @IsNumber()
  @IsOptional()
  customerId?: number;

  @ApiPropertyOptional({
    example: "General remark",
    description: "General remark",
  })
  @IsString()
  @IsOptional()
  remark?: string;

  @ApiPropertyOptional({ example: "CARES-001", description: "CARES system ID" })
  @IsString()
  @IsOptional()
  caresId?: string;

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description: "Associated shelter ID",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;

  @ApiPropertyOptional({
    example: "employee-uuid-5678",
    description: "Employee who created this record",
  })
  @IsString()
  @IsOptional()
  createdByEmployeeId?: string;
}
