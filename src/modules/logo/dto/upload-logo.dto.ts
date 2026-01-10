import { IsString, IsNotEmpty } from 'class-validator';

export class UploadLogoDto {
  @IsString()
  @IsNotEmpty()
  file: string; // Base64 encoded image (with or without data URL prefix)
}
