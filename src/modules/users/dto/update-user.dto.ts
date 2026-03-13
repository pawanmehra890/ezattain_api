import { IsNumber, IsString, IsNotEmpty, IsOptional, IsEmail, Matches } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiProperty({ example: 1001, description: 'Enroll ID of the client to update' })
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @ApiPropertyOptional({ example: 'STF-0042', description: 'Staff number' })
  @IsString()
  @IsOptional()
  staffNumber?: string;

  @ApiPropertyOptional({ example: 'Jane Doe', description: 'Updated full name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: 4, description: 'Updated department ID' })
  @IsNumber()
  @IsOptional()
  departmentId?: number;

  @ApiPropertyOptional({ example: '5678', description: 'Updated punch/PIN password' })
  @IsString()
  @IsOptional()
  punchPwd?: string;

  @ApiPropertyOptional({ example: 'jane@example.com', description: 'Updated email address' })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: '+1-555-0199', description: 'Updated phone number' })
  @IsString()
  @IsOptional()
  @Matches(/^[\d\s\-\+\(\)]+$/, {
    message: 'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses',
  })
  phone?: string;

  @ApiPropertyOptional({ example: 'ID-9876', description: 'Government ID number' })
  @IsString()
  @IsOptional()
  idNumber?: string;

  @ApiPropertyOptional({ example: '+1-555-0100', description: 'Mobile number' })
  @IsString()
  @IsOptional()
  mobile?: string;

  @ApiPropertyOptional({ example: 'F', description: 'Sex – M or F' })
  @IsString()
  @IsOptional()
  sex?: string;

  @ApiPropertyOptional({ example: '456 Oak Ave', description: 'Address' })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: 'Female', description: 'Gender string (mapped to sex internally)' })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiPropertyOptional({ example: 'CARES-002', description: 'CARES system ID (mapped to icCard internally)' })
  @IsString()
  @IsOptional()
  caresId?: string;

  @ApiPropertyOptional({ example: 'shelter-uuid-1234', description: 'Move client to a different shelter' })
  @IsString()
  @IsOptional()
  shelterId?: string;
}
