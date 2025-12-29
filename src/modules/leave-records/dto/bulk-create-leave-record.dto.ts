import { IsArray, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateLeaveRecordDto } from './create-leave-record.dto';

export class BulkCreateLeaveRecordDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateLeaveRecordDto)
  rows: CreateLeaveRecordDto[];
}

