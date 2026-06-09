import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateUserDto } from "./create-user.dto";

export class BulkCreateUserDto {
  @ApiProperty({
    type: [CreateUserDto],
    description: "Array of user records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateUserDto)
  rows: CreateUserDto[];
}
