import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RoomsUploadExcelDto {
    @ApiProperty({
        example: 'base64encodedstring==',
        description: 'Base64-encoded Excel (.xlsx) file. Expected columns: roomNumber, floor, bedNumber, status',
    })
    @IsString()
    @IsNotEmpty()
    file: string;
}
