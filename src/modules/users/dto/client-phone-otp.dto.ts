import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ClientPhoneOtpSendDto {
  @ApiProperty({ example: '5550100123', description: 'Local phone digits (without country code)' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: '+1', description: 'Phone country code' })
  @IsString()
  @IsOptional()
  countryCode?: string;
}
