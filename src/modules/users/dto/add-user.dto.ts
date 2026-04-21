import { IsNumber, IsString, IsNotEmpty, IsOptional, Matches, IsEmail, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AddUserDto {
  @ApiProperty({ example: 1001, description: 'Enroll ID – unique numeric ID for attendance device' })
  @IsNumber()
  @IsNotEmpty()
  enrollId: number;

  @ApiProperty({ example: 'STF-0042', description: 'Staff number' })
  @IsString()
  @IsNotEmpty()
  staffNumber: string;

  @ApiProperty({ example: 'John Doe', description: 'Full name of the client' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 3, description: 'Department ID to assign the client to' })
  @IsNumber()
  @IsNotEmpty()
  departmentId: number;

  @ApiProperty({ example: '1234', description: 'Punch/PIN password for attendance device' })
  @IsString()
  @IsNotEmpty()
  punchPwd: string;

  @ApiPropertyOptional({ example: '+1-555-0100', description: 'Phone number (digits, spaces, hyphens, +, parentheses only)' })
  @IsString()
  @IsOptional()
  @Matches(/^[\d\s\-\+\(\)]+$/, {
    message: 'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses',
  })
  phone?: string;

  @ApiPropertyOptional({ example: 'john@example.com', description: 'Email address' })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: 'Male', description: 'Gender (stored locally only, not sent to device)' })
  @IsString()
  @IsOptional()
  gender?: string;

  @ApiPropertyOptional({ example: 'CARES-001', description: 'CARES system ID (stored locally only)' })
  @IsString()
  @IsOptional()
  caresId?: string;

  @ApiPropertyOptional({ example: 'a59fd7fb-7656-495b-85fb-ca5852eea971', description: 'Shelter/facility UUID (auto-set from JWT for shelter users)' })
  @IsUUID()
  @IsOptional()
  shelterId?: string;
}
