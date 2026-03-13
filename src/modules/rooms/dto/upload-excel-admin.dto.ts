import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UploadExcelAdminDto {
    @ApiProperty({
        example: 'base64encodedstring==',
        description: 'Base64-encoded Excel (.xlsx) file. Expected columns: roomNumber, floor, bedNumber, status',
    })
    @IsString()
    @IsNotEmpty()
    file: string;

    @ApiProperty({ example: 'shelter-uuid-1234', description: 'Target shelter ID (admin specifies explicitly)' })
    @IsString()
    @IsNotEmpty()
    shelterId: string;
}
