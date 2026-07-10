import { IsString, IsUUID, IsIn, IsInt, Min, IsOptional, Max } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";

export class CompanySubscribeDto {
  @ApiProperty({ description: "Member plan UUID to subscribe to" })
  @IsString()
  @IsUUID()
  planId: string;

  @ApiProperty({ enum: ["monthly", "yearly"] })
  @IsIn(["monthly", "yearly"])
  billingInterval: "monthly" | "yearly";

  @ApiProperty({ description: "Number of clients to bill for", minimum: 1 })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  clientCount: number;

  @ApiPropertyOptional({ description: "Number of years to subscribe for", minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  yearCount?: number;

  @ApiPropertyOptional({ description: "Number of months to subscribe for", minimum: 1, maximum: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  @Type(() => Number)
  monthCount?: number;

  @ApiPropertyOptional({ description: "Coupon code to apply to the subscription" })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({ description: "Stripe Payment Intent ID" })
  @IsOptional()
  @IsString()
  paymentIntentId?: string;
}
