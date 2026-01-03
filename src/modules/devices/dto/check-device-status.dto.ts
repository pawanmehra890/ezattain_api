import { IsString, IsNotEmpty } from 'class-validator';

export class CheckDeviceStatusDto {
    @IsString()
    @IsNotEmpty()
    series: string;
}

