import { IsNumber, IsString, IsNotEmpty } from 'class-validator';

export class AddUserDto {
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @IsString()
  @IsNotEmpty()
  staffNumber: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsNumber()
  @IsNotEmpty()
  departmentId: number;

  @IsString()
  @IsNotEmpty()
  punchPwd: string;
}

