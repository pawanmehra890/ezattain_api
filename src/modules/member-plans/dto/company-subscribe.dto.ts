import { IsString, IsUUID, IsIn, IsInt, Min, IsOptional, Max } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type, Transform } from "class-transformer";

export class CompanySubscribeDto {
  @ApiPropertyOptional({ description: "Member plan UUID to subscribe to" })
  @IsOptional()
  @IsString()
  @IsUUID()
  // Convert empty string "" to undefined so @IsOptional() skips validation
  @Transform(({ value }) => (value === "" ? undefined : value))
  planId?: string;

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

  @ApiPropertyOptional({ description: "Stripe Payment Intent ID (legacy)" })
  @IsOptional()
  @IsString()
  paymentIntentId?: string;

  @ApiPropertyOptional({ description: "Stripe Checkout Session ID (hosted redirect flow)" })
  @IsOptional()
  @IsString()
  sessionId?: string;
}

