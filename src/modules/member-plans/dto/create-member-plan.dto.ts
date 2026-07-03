import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsArray,
  IsIn,
  IsObject,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";

export class CreateMemberPlanDto {
  @ApiProperty() @IsString() name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Type(() => Number) price?: number;
  @ApiProperty() @IsNumber() @Type(() => Number) monthlyPrice: number;
  @ApiProperty() @IsNumber() @Type(() => Number) yearlyPrice: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(["weekly", "monthly", "quarterly", "semi_annual", "yearly"])
  billingInterval?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPopular?: boolean;
  // Accept flexible feature shapes from frontend (featureId, label, value, included)
  @ApiPropertyOptional() @IsOptional() @IsArray() features?: Record<
    string,
    any
  >[];
}
