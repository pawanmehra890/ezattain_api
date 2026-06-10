import { IsString, IsNotEmpty, IsIn } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UpdateBedStatusDto {
  @ApiProperty({
    example: "A1",
    description: "Bed number whose status should be updated",
  })
  @IsString()
  @IsNotEmpty()
  bedNumber: string;

  @ApiProperty({
    example: "out of order",
    enum: ["vacant", "out of order"],
    description: "New status for the bed",
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(["vacant", "out of order"], {
    message: 'Status must be either "vacant" or "out of order"',
  })
  status: string;
}
