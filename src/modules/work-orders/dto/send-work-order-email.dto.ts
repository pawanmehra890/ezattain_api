import { IsString, IsNotEmpty, IsEmail, IsArray, ArrayMinSize } from 'class-validator';
import { Transform } from 'class-transformer';

export class SendWorkOrderEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'Work order ID is required' })
  workOrderId: string;

  @IsArray({ message: 'emails must be an array' })
  @ArrayMinSize(1, { message: 'At least one email is required' })
  @IsEmail({}, { each: true, message: 'Each email must be a valid email address' })
  @Transform(({ value }) => (Array.isArray(value) ? value : value ? [value] : []))
  emails: string[];
}
