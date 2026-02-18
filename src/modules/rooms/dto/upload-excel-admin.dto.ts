import { IsString, IsNotEmpty } from 'class-validator';

export class UploadExcelAdminDto {
    @IsString()
    @IsNotEmpty()
    file: string; // Base64 encoded Excel file

    @IsString()
    @IsNotEmpty()
    shelterId: string; // Shelter ID for admin to specify
}
