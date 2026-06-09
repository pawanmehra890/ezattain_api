import { IsString, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class WhatsappAnnouncementRecipientDto {
  @ApiProperty({
    example: "+919012927368",
    description: "Verified WhatsApp number (E.164)",
  })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({
    example: "John Doe",
    description: "Client or employee display name (template {{1}})",
  })
  @IsString()
  @IsNotEmpty()
  recipientName: string;
}
