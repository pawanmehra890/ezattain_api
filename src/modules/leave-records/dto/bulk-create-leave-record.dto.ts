import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateLeaveRecordDto } from "./create-leave-record.dto";

export class BulkCreateLeaveRecordDto {
  @ApiProperty({
    type: [CreateLeaveRecordDto],
    description: "Array of records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateLeaveRecordDto)
  rows: CreateLeaveRecordDto[];
}
