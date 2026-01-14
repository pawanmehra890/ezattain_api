import { IsNumber, IsString, IsNotEmpty, IsOptional, IsEmail, Matches } from 'class-validator';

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

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @Matches(/^[\d\s\-\+\(\)]+$/, {
    message:
      'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses',
  })
  phone?: string;

  // Optional caresId stored only in local DB, not sent to external API
  @IsString()
  @IsOptional()
  caresId?: string;
}

