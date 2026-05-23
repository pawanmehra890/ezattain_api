import { IsString, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CompanySubscribeDto {
  @ApiProperty({ description: 'Member plan UUID to subscribe to' })
  @IsString()
  @IsUUID()
  planId: string;
}
