import { IsNotEmpty, IsOptional, IsString, IsArray } from 'class-validator';

export class VerifyEmployeeInvitationDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  role: string;

  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  facilityIds: string[];
}
