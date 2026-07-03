import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from "class-validator";

export class CreateEmployeeInvitationDto {
  @IsEmail()
  @IsNotEmpty()
  invitedEmail: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  firstName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  lastName?: string;

  @IsString()
  @IsOptional()
  shelterId?: string;

  // Optional role for the invited employee
  @IsString()
  @IsOptional()
  role?: string;

  // Optional facility identifier (could be same as shelter or separate)
  @IsString()
  @IsOptional()
  facilityId?: string;
}
