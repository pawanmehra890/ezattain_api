import { IsNumber, IsString, IsNotEmpty, IsOptional } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AssignUserToBedDto {
  @ApiProperty({
    example: 1001,
    description: "Enroll ID of the client to assign to the bed",
  })
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @ApiPropertyOptional({
    example: "John Doe",
    description: "Client name (optional, for display purposes)",
  })
  @IsString()
  @IsOptional()
  clientName?: string;
}
