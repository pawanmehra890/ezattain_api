import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class EmployeesUploadExcelDto {
    @ApiProperty({
        example: 'base64encodedstring==',
        description: 'Base64-encoded Excel (.xlsx) file containing employee rows. Expected columns: fullName, email, phone, department, sex, status, password',
    })
    @IsString()
    @IsNotEmpty()
    file: string;
}
