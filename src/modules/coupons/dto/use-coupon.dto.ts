import { IsString, IsNumber, Min, IsOptional } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class UseCouponDto {
  @ApiProperty({ example: "SAVE50" })
  @IsString()
  code: string;

  @ApiProperty({ example: 100 })
  @IsNumber()
  @Min(0)
  orderAmount: number;

  @ApiPropertyOptional({ example: "order_12345" })
  @IsOptional()
  @IsString()
  orderId?: string;
}
