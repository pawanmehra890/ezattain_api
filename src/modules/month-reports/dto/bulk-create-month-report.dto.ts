import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateMonthReportDto } from './create-month-report.dto';

export class BulkCreateMonthReportDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateMonthReportDto)
  rows: CreateMonthReportDto[];
}

