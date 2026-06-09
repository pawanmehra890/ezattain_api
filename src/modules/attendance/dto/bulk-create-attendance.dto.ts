import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateAttendanceDto } from "./create-attendance.dto";

export class BulkCreateAttendanceDto {
  @ApiProperty({
    type: [CreateAttendanceDto],
    description: "Array of attendance records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAttendanceDto)
  rows: CreateAttendanceDto[];
}
