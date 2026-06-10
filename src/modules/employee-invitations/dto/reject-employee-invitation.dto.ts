import { IsOptional, IsString } from "class-validator";

export class RejectEmployeeInvitationDto {
  @IsString()
  @IsOptional()
  id?: string;

  @IsString()
  @IsOptional()
  rejectionReason?: string;
}
