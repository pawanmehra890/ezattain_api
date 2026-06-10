import { IsArray, IsNumber, IsNotEmpty } from "class-validator";
import { Type, Transform } from "class-transformer";
import { ApiProperty } from "@nestjs/swagger";

export class RemoveUserDto {
  @ApiProperty({
    example: [1001, 1002],
    description:
      "Array of enroll IDs to remove/discharge. Accepts a single number or an array.",
    type: [Number],
  })
  @Transform(({ value }) => {
    if (!Array.isArray(value)) {
      const num = typeof value === "string" ? parseInt(value, 10) : value;
      return isNaN(num) ? value : [num];
    }
    return value.map((v) => {
      const num = typeof v === "string" ? parseInt(v, 10) : v;
      return isNaN(num) ? v : num;
    });
  })
  @IsNotEmpty()
  @IsArray()
  @Type(() => Number)
  @IsNumber({}, { each: true })
  enrollId: number[];
}
