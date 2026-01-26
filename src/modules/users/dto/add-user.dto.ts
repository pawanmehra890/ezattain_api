import { IsNumber, IsString, IsNotEmpty, IsOptional, Matches, IsEmail } from 'class-validator';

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

  @IsString()
  @IsOptional()
  @Matches(/^[\d\s\-\+\(\)]+$/, {
    message:
      'Phone number must contain only digits, spaces, hyphens, plus signs, and parentheses',
  })
  phone?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  // Optional gender stored only in local DB, not sent to external API (mapped to sex)
  @IsString()
  @IsOptional()
  gender?: string;

  // Optional caresId stored only in local DB, not sent to external API
  @IsString()
  @IsOptional()
  caresId?: string;
}

