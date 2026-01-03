import { IsNumber, IsString, IsNotEmpty } from 'class-validator';

export class AssignUserToBedDto {
  @IsNumber()
  @IsNotEmpty()
  enrollId: number; // User's enrollId to assign to the bed
}


