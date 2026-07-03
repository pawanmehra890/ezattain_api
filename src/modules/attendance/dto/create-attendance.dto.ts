import { IsNumber, IsString, IsOptional, IsNotEmpty } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateAttendanceDto {
  @ApiProperty({
    example: 5001,
    description: "Unique record ID from the attendance device",
  })
  @IsNumber()
  @IsNotEmpty()
  id: number;

  @ApiProperty({ example: 42, description: "Numeric staff/client ID" })
  @IsNumber()
  @IsNotEmpty()
  staffId: number;

  @ApiProperty({ example: "STF-0042", description: "Staff number string" })
  @IsString()
  @IsNotEmpty()
  staffNumber: string;

  @ApiProperty({
    example: 1001,
    description: "Client enroll ID (used for device check-in)",
  })
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @ApiProperty({ example: "John Doe", description: "Client full name" })
  @IsString()
  @IsNotEmpty()
  staffName: string;

  @ApiPropertyOptional({ example: 1, description: "Attendance type code" })
  @IsNumber()
  @IsOptional()
  type?: number;

  @ApiPropertyOptional({
    example: "SUP-001",
    description: "Supplement record ID",
  })
  @IsString()
  @IsOptional()
  supplementId?: string;

  @ApiPropertyOptional({
    example: 1704067200,
    description: "Arrive time as Unix timestamp",
  })
  @IsNumber()
  @IsOptional()
  arriveTime?: number;

  @ApiPropertyOptional({
    example: "2024-01-01 08:00:00",
    description: "Arrive time as formatted string",
  })
  @IsString()
  @IsOptional()
  arriveTimeStr?: string;

  @ApiPropertyOptional({
    example: "ABC123",
    description: "Device series number",
  })
  @IsString()
  @IsOptional()
  series?: string;

  @ApiPropertyOptional({
    example: 1,
    description: "Recognition mode code (e.g. face, card, PIN)",
  })
  @IsNumber()
  @IsOptional()
  mode?: number;

  @ApiPropertyOptional({
    example: 0,
    enum: [0, 1],
    description:
      "Direction – 0 = check-in (arrival), 1 = check-out (departure)",
  })
  @IsNumber()
  @IsOptional()
  inout?: number;

  @ApiPropertyOptional({ example: 0, description: "Event code" })
  @IsNumber()
  @IsOptional()
  event?: number;

  @ApiPropertyOptional({ example: "CP-01", description: "Checkpoint ID" })
  @IsString()
  @IsOptional()
  checkpointId?: string;

  @ApiPropertyOptional({ example: "-73.935242", description: "GPS longitude" })
  @IsString()
  @IsOptional()
  longitude?: string;

  @ApiPropertyOptional({ example: "40.730610", description: "GPS latitude" })
  @IsString()
  @IsOptional()
  latitude?: string;

  @ApiPropertyOptional({
    example: "123 Main St, New York, NY",
    description: "Physical address at time of punch",
  })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({
    example: "Breakfast",
    description:
      "Remark attached to the record (e.g. Breakfast, Lunch, Dinner)",
  })
  @IsString()
  @IsOptional()
  remark?: string;

  @ApiPropertyOptional({ example: 99, description: "Customer ID" })
  @IsNumber()
  @IsOptional()
  customerId?: number;

  @ApiPropertyOptional({
    example: "data:image/png;base64,...",
    description: "Base64-encoded log image captured at punch",
  })
  @IsString()
  @IsOptional()
  logimage?: string;

  @ApiPropertyOptional({
    example: 36.6,
    description: "Body temperature in Celsius",
  })
  @IsNumber()
  @IsOptional()
  temperature?: number;

  @ApiPropertyOptional({
    example: "97.9",
    description: "Body temperature in Fahrenheit",
  })
  @IsString()
  @IsOptional()
  temperatureFah?: string;

  @ApiPropertyOptional({ example: 3, description: "Department ID" })
  @IsNumber()
  @IsOptional()
  deptId?: number;

  @ApiPropertyOptional({ example: "Shelter A", description: "Department name" })
  @IsString()
  @IsOptional()
  deptName?: string;

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description: "Associated shelter ID",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
