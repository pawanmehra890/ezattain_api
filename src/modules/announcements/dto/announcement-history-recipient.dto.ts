import { IsString, IsOptional, IsIn, IsEmail } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class AnnouncementHistoryRecipientDto {
  @ApiProperty({
    example: "client",
    description: "Recipient category",
    enum: ["client", "employee"],
  })
  @IsString()
  @IsIn(["client", "employee"])
  recipientsType: "client" | "employee";

  @ApiPropertyOptional({ example: "John Doe" })
  @IsString()
  @IsOptional()
  recipientName?: string;

  @ApiPropertyOptional({ example: "user@example.com" })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: "+15551234567" })
  @IsString()
  @IsOptional()
  phoneNumber?: string;

  @ApiPropertyOptional({ example: "+15559876543" })
  @IsString()
  @IsOptional()
  whatsappNumber?: string;
}
