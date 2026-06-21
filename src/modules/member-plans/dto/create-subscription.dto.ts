import { IsString, IsOptional, IsIn, IsDateString, IsInt, IsNumber, Min, Max } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";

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

  @ApiPropertyOptional({ enum: ["monthly", "yearly"] })
  @IsOptional()
  @IsIn(["monthly", "yearly"])
  billingInterval?: "monthly" | "yearly";

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  clientCount?: number;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  yearCount?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(6)
  @Type(() => Number)
  monthCount?: number;

  @ApiPropertyOptional({ description: "Optional coupon code to apply" })
  @IsOptional()
  @IsString()
  couponCode?: string;

  @ApiPropertyOptional({ enum: ["unpaid", "partial", "paid"], description: "Payment status" })
  @IsOptional()
  @IsIn(["unpaid", "partial", "paid"])
  paymentStatus?: "unpaid" | "partial" | "paid";

  @ApiPropertyOptional({ description: "Amount paid upfront", minimum: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  paidAmount?: number;

  @ApiPropertyOptional({ enum: ["cash", "upi", "netbanking"], description: "Payment mode" })
  @IsOptional()
  @IsIn(["cash", "upi", "netbanking"])
  paymentMode?: "cash" | "upi" | "netbanking";

  @ApiPropertyOptional({ description: "Optional payment note" })
  @IsOptional()
  @IsString()
  paymentNotes?: string;
}

