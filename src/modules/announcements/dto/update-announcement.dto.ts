import { IsString, IsArray, IsEmail, IsOptional } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({
    example: "Updated: Shelter reopens Monday",
    description: "Updated subject line",
  })
  @IsString()
  @IsOptional()
  subject?: string;

  @ApiPropertyOptional({
    example: "The shelter will reopen Monday morning at 8am.",
    description: "Updated message body",
  })
  @IsString()
  @IsOptional()
  message?: string;

  @ApiPropertyOptional({
    example: ["staff@shelter.org"],
    description: "Updated recipient email list",
    isArray: true,
    type: String,
  })
  @IsArray()
  @IsEmail({}, { each: true })
  @IsOptional()
  emails?: string[];
}
