import { IsString, IsNotEmpty, IsOptional, IsIn } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AddBedToRoomDto {
  @ApiProperty({
    example: "B2",
    description: "Unique bed number to add to the room",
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
