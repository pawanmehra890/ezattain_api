import {
  IsString,
  IsNotEmpty,
  IsArray,
  IsEmail,
  IsOptional,
  IsBoolean,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { WhatsappAnnouncementRecipientDto } from "./whatsapp-announcement-recipient.dto";
import { AnnouncementHistoryRecipientDto } from "./announcement-history-recipient.dto";

export class CreateAnnouncementDto {
  @ApiProperty({
    example: "Shelter closed this Sunday",
    description: "Email subject line",
  })
  @IsString()
  @IsNotEmpty()
  subject: string;

  @ApiProperty({
    example: "The shelter will be closed for maintenance on Sunday 20th.",
    description: "Body of the announcement email",
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  message: string;

  @ApiProperty({
    example: ["staff@shelter.org", "manager@shelter.org"],
    description: "Recipient email addresses",
    isArray: true,
    type: String,
  })
  @IsArray()
  @IsEmail({}, { each: true })
  @IsNotEmpty()
  emails: string[];

  @ApiPropertyOptional({
    example: "shelter-uuid-1234",
    description:
      "Shelter (facility) ID — overrides the shelterId from the JWT token",
  })
  @IsString()
  @IsOptional()
  shelterId?: string;

  @ApiPropertyOptional({
    example: true,
    description: "Send announcement via email",
  })
  @IsBoolean()
  @IsOptional()
  sendEmail?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: "Send announcement via SMS",
  })
  @IsBoolean()
  @IsOptional()
  sendSms?: boolean;

  @ApiPropertyOptional({
    example: false,
    description: "Send announcement via WhatsApp (verified numbers only)",
  })
  @IsBoolean()
  @IsOptional()
  sendWhatsapp?: boolean;

  @ApiPropertyOptional({
    description: "SMS recipients (phone + name per recipient)",
    type: [WhatsappAnnouncementRecipientDto],
  })
  @ValidateIf((o) => o.sendSms === true)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhatsappAnnouncementRecipientDto)
  @IsOptional()
  smsRecipients?: WhatsappAnnouncementRecipientDto[];

  @ApiPropertyOptional({
    example: ["+15550100", "+919012927368"],
    description: "Recipient phone numbers for SMS (legacy — use smsRecipients)",
    isArray: true,
    type: String,
  })
  @ValidateIf((o) => o.sendSms === true)
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  phones?: string[];

  @ApiPropertyOptional({
    description: "Verified WhatsApp recipients (phone + name per recipient)",
    type: [WhatsappAnnouncementRecipientDto],
  })
  @ValidateIf((o) => o.sendWhatsapp === true)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhatsappAnnouncementRecipientDto)
  @IsOptional()
  whatsappRecipients?: WhatsappAnnouncementRecipientDto[];

  @ApiPropertyOptional({
    example: "Main Street Shelter",
    description: "Facility name for WhatsApp template {{2}}",
  })
  @IsString()
  @IsOptional()
  facilityName?: string;

  @ApiPropertyOptional({
    example: "Acme Care Inc.",
    description: "Company name for WhatsApp template {{4}}",
  })
  @IsString()
  @IsOptional()
  companyName?: string;

  @ApiPropertyOptional({
    description: "Per-recipient history records to persist when sending",
    type: [AnnouncementHistoryRecipientDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnnouncementHistoryRecipientDto)
  @IsOptional()
  historyRecipients?: AnnouncementHistoryRecipientDto[];
}
