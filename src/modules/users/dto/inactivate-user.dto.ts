import { IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class InactivateUserDto {
  @ApiProperty({ example: 105, description: "Client enroll ID to inactivate" })
  @IsNotEmpty()
  enrollId: number | string;
}
