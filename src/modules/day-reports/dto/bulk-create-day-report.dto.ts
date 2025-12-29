import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateDayReportDto } from './create-day-report.dto';

export class BulkCreateDayReportDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreateDayReportDto)
    rows: CreateDayReportDto[];
}

