import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateMonthReportDto } from "./create-month-report.dto";

export class BulkCreateMonthReportDto {
  @ApiProperty({
    type: [CreateMonthReportDto],
    description: "Array of records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMonthReportDto)
  rows: CreateMonthReportDto[];
}
