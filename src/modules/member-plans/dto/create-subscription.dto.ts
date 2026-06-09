import { IsString, IsOptional, IsIn, IsDateString } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateSubscriptionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() shelterId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shelterName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() companyId?: string;
  @ApiProperty() @IsString() planId: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(["active", "trial", "past_due", "expired", "cancelled"])
  status?: "active" | "trial" | "past_due" | "expired" | "cancelled";
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
}
