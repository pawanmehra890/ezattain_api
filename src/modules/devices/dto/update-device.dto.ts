import { IsString, IsNumber, IsArray, IsOptional } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateDeviceDto {
  @ApiPropertyOptional({
    example: "Lobby Scanner",
    description: "Updated device name",
  })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 2, description: "Updated device type code" })
  @IsNumber()
  @IsOptional()
  type?: number;

  @ApiPropertyOptional({
    example: [2, 4],
    description: "Updated department IDs",
    isArray: true,
    type: Number,
  })
  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  departmentIds?: number[];

  @ApiPropertyOptional({ example: [10, 11], isArray: true, type: Number })
  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  staffIds?: number[];

  @ApiPropertyOptional({ example: [5, 6], isArray: true, type: Number })
  @IsArray()
  @IsNumber({}, { each: true })
  @IsOptional()
  spstaffIds?: number[];

  @ApiPropertyOptional({
    example: "ZKTeco MA300",
    description: "Updated model name",
  })
  @IsString()
  @IsOptional()
  modelname?: string;

  @ApiPropertyOptional({
    example: "192.168.1.100",
    description: "Device IP address",
  })
  @IsString()
  @IsOptional()
  ip?: string;

  @ApiPropertyOptional({
    example: "Moved to west wing",
    description: "Update remark",
  })
  @IsString()
  @IsOptional()
  remark?: string;

  @ApiPropertyOptional({
    example: "West Wing",
    description: "Updated physical location",
  })
  @IsString()
  @IsOptional()
  location?: string;

  @ApiPropertyOptional({
    example: "exit",
    enum: ["entry", "exit", "main"],
    description: "Updated machine type",
  })
  @IsString()
  @IsOptional()
  machineType?: string;

  @ApiPropertyOptional({
    example: "staff",
    enum: ["client", "staff", "visitor"],
    description: "Updated machine purpose",
  })
  @IsString()
  @IsOptional()
  machineFor?: string;

  @ApiPropertyOptional({
    example: "shelter-uuid-5678",
    description: "Reassign device to a different shelter (admin only)",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;

  @ApiPropertyOptional({
    example: "NEW-SERIES-001",
    description: "Update device series number (admin only)",
  })
  @IsString()
  @IsOptional()
  series?: string;
}
