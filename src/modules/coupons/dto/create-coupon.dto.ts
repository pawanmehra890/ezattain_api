import {
  IsString,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  IsBoolean,
  IsDateString,
  IsUUID,
  IsInt,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateCouponDto {
  @ApiProperty({ example: "SAVE50" })
  @IsString()
  code: string;

  @ApiPropertyOptional({ example: "50% discount on first month plan" })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: ["flat", "percentage"], example: "percentage" })
  @IsEnum(["flat", "percentage"])
  discountType: "flat" | "percentage";

  @ApiProperty({ example: 50 })
  @IsNumber()
  @Min(0)
  discountValue: number;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUsesPerUser?: number;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;

  @ApiPropertyOptional({ example: "2026-06-15T00:00:00.000Z" })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: "2026-06-30T00:00:00.000Z" })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ example: "b7f3c271-de68-4c5f-89ab-ee63bd66d76e" })
  @IsOptional()
  @IsUUID()
  companyId?: string;
}
