import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateDayReportDto } from "./create-day-report.dto";

export class BulkCreateDayReportDto {
  @ApiProperty({
    type: [CreateDayReportDto],
    description: "Array of records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDayReportDto)
  rows: CreateDayReportDto[];
}
