import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';

export class CompanyLoginDto {
  @ApiProperty({ enum: ['email', 'mobile'], example: 'email' })
  @IsIn(['email', 'mobile'])
  loginMethod: 'email' | 'mobile';

  @ApiPropertyOptional({ example: 'company@example.com' })
  @ValidateIf((o) => o.loginMethod === 'email')
  @IsEmail({}, { message: 'Please provide a valid email' })
  @IsNotEmpty()
  email?: string;

  @ApiPropertyOptional({ example: '+12025550123' })
  @ValidateIf((o) => o.loginMethod === 'mobile')
  @IsString()
  @IsNotEmpty()
  mobileNumber?: string;

  @ApiProperty({ example: 'password123', minLength: 6 })
  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
