import {
    Controller,
    Post,
    Get,
    Param,
    Body,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { AddDeviceDto } from './dto/add-device.dto';

@Controller('devices')
export class DevicesController {
    constructor(
        private readonly devicesService: DevicesService,
    ) { }

    @Post('add')
    @HttpCode(HttpStatus.CREATED)
    async addDevice(@Body() addDeviceDto: AddDeviceDto) {
        return this.devicesService.addDevice(addDeviceDto);
    }

    @Get()
    async findAll() {
        return this.devicesService.findAll();
    }

    @Get('series/:series')
    async findBySeries(@Param('series') series: string) {
        return this.devicesService.findBySeries(series);
    }
}

