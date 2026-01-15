import { IsString, IsNotEmpty, IsEmail } from 'class-validator';

export class SendWorkOrderEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'Work order ID is required' })
  workOrderId: string;

  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty({ message: 'Email is required' })
  email: string;
}
