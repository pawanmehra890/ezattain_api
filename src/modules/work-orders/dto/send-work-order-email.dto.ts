import {
  IsString,
  IsNotEmpty,
  IsEmail,
  IsArray,
  ArrayMinSize,
} from "class-validator";
import { Transform } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";

export class SendWorkOrderEmailDto {
  @ApiProperty({
    example: "work-order-uuid-1234",
    description: "UUID of the work order to send details for",
  })
  @IsString()
  @IsNotEmpty({ message: "Work order ID is required" })
  workOrderId: string;

  @ApiProperty({
    example: ["manager@shelter.org", "maintenance@shelter.org"],
    description: "One or more recipient email addresses",
    isArray: true,
    type: String,
  })
  @IsArray({ message: "emails must be an array" })
  @ArrayMinSize(1, { message: "At least one email is required" })
  @IsEmail(
    {},
    { each: true, message: "Each email must be a valid email address" },
  )
  @Transform(({ value }) =>
    Array.isArray(value) ? value : value ? [value] : [],
  )
  emails: string[];
}
