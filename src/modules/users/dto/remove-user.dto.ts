import { IsArray, IsNumber, IsNotEmpty, IsString, ValidateIf } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class RemoveUserDto {
  @Transform(({ value }) => {
    // Handle both single value and array, convert strings to numbers
    if (!Array.isArray(value)) {
      // Single value - convert to array
      const num = typeof value === 'string' ? parseInt(value, 10) : value;
      return isNaN(num) ? value : [num];
    }
    // Array - convert each element
    return value.map(v => {
      const num = typeof v === 'string' ? parseInt(v, 10) : v;
      return isNaN(num) ? v : num;
    });
  })
  @IsNotEmpty()
  @IsArray()
  @Type(() => Number)
  @IsNumber({}, { each: true })
  enrollId: number[];
}

