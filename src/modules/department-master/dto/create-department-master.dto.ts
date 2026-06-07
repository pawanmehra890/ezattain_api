import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CreateDepartmentMasterDto {
  @ApiProperty({ description: 'Department title', example: 'Engineering' })
  @IsString()
  @IsNotEmpty({ message: 'Title is required' })
  title: string;
}
