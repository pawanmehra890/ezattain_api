import { IsArray, IsNumber, IsNotEmpty } from 'class-validator';

export class RemoveUserDto {
  @IsArray()
  @IsNumber({}, { each: true })
  @IsNotEmpty()
  enrollId: number[];
}

