import {
  IsString,
  IsNumber,
  IsNotEmpty,
  IsArray,
  IsOptional,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AddDeviceDto {
  @ApiProperty({
    example: "ABC123",
    description: "Unique device series / serial number",
  })
  @IsString()
  @IsNotEmpty()
  series: string;

  @ApiProperty({
    example: 1,
    description: "Device type code from the attendance system",
  })
  @IsNumber()
  @IsNotEmpty()
  type: number;

  @ApiProperty({
    example: "Front Door Scanner",
    description: "Human-readable device name",
  })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({
    example: [1, 3],
    description: "Department IDs this device is linked to",
    isArray: true,
    type: Number,
  })
  @IsArray()
  @IsNumber({}, { each: true })
  @IsNotEmpty()
  departmentIds: number[];

  @ApiPropertyOptional({
    example: "ZKTeco F22",
    description: "Device model name",
  })
  @IsString()
  @IsOptional()
  modelname?: string;

  @ApiPropertyOptional({
    example: "Main Entrance",
    description: "Physical location of the device",
  })
  @IsString()
  @IsOptional()
  location?: string;

  @ApiPropertyOptional({
    example: "entry",
    description: "Machine type category (e.g. entry, exit, main)",
  })
  @IsString()
  @IsOptional()
  machineType?: string;

  @ApiPropertyOptional({
    example: "uuid-of-shelter",
    description:
      "Facility (shelter) ID — required for company role users instead of token shelterId",
  })
  @IsString()
  @IsOptional()
  facilityId?: string;

  @ApiPropertyOptional({
    example: "client",
    description: "Purpose of the machine (e.g. client, staff, visitor)",
  })
  @IsString()
  @IsOptional()
  machineFor?: string;
}
