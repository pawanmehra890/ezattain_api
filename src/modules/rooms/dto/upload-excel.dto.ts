import { IsString, IsNotEmpty } from 'class-validator';

export class UploadExcelDto {
    @IsString()
    @IsNotEmpty()
    file: string; // Base64 encoded Excel file
}

