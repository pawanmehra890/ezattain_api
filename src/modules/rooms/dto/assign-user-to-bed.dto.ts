import { IsNumber, IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class AssignUserToBedDto {
  @IsNumber()
  @IsNotEmpty()
  enrollId: number; // User's enrollId to assign to the bed

  @IsString()
  @IsOptional()
  clientName?: string; // Client name (optional)
}


