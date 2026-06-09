import { IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";
import { CreateDepartmentDto } from "./create-department.dto";

export class BulkCreateDepartmentDto {
  @ApiProperty({
    type: [CreateDepartmentDto],
    description: "Array of records to create in bulk",
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDepartmentDto)
  rows: CreateDepartmentDto[];
}
