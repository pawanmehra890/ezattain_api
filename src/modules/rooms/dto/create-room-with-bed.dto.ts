import {
  IsString,
  IsNotEmpty,
  IsNumber,
  IsArray,
  ValidateNested,
  IsOptional,
  IsIn,
  ArrayMinSize,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class BedDto {
  @ApiProperty({
    example: "A1",
    description: "Unique bed number within the room",
  })
  @IsString()
  @IsNotEmpty()
  bedNumber: string;

  @ApiPropertyOptional({
    example: "vacant",
    enum: ["vacant", "out of order"],
    description: "Initial bed status (default: vacant)",
  })
  @IsString()
  @IsOptional()
  @IsIn(["vacant", "out of order"], {
    message: 'Status must be either "vacant" or "out of order"',
  })
  status?: string;
}

export class CreateRoomWithBedDto {
  @ApiProperty({ example: "101", description: "Room number identifier" })
  @IsString()
  @IsNotEmpty()
  roomNumber: string;

  @ApiProperty({ example: 1, description: "Floor number the room is on" })
  @IsNumber()
  @IsNotEmpty()
  floor: number;

  @ApiProperty({
    type: [BedDto],
    description: "Array of beds to create with the room (min 1 bed required)",
    minItems: 1,
  })
  @IsArray()
  @ArrayMinSize(1, { message: "At least one bed is required" })
  @ValidateNested({ each: true })
  @Type(() => BedDto)
  beds: BedDto[];

  @ApiPropertyOptional({
    example: "a59fd7fb-7656-495b-85fb-ca5852eea971",
    description: "Shelter UUID (taken from JWT if not provided)",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
