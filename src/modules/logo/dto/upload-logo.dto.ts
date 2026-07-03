import { IsString, IsNotEmpty } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class UploadLogoDto {
  @ApiProperty({
    example: "data:image/png;base64,iVBORw0KGgo...",
    description:
      "Base64-encoded image string (with or without the data URL prefix)",
  })
  @IsString()
  @IsNotEmpty()
  file: string;
}
