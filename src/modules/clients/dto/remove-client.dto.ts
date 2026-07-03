import {
  IsArray,
  IsNumber,
  IsNotEmpty,
  IsOptional,
  IsString,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RemoveClientDto {
  @ApiProperty({
    example: [1001, 1002],
    description: "Array of client enroll IDs to remove from the device",
    isArray: true,
    type: Number,
  })
  @IsArray()
  @IsNumber({}, { each: true })
  @IsNotEmpty()
  enrollId: number[];

  @ApiPropertyOptional({
    example: ["client-uuid-1", "client-uuid-2"],
    description:
      "Optional list of local DB client IDs to also delete from the database",
    isArray: true,
    type: String,
  })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  clientIds?: string[];
}
