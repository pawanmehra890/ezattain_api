import {
    Controller,
    Post,
    Get,
    Param,
    Body,
    Query,
    Request,
    HttpCode,
    HttpStatus,
    BadRequestException,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { AddDeviceDto } from './dto/add-device.dto';
import { CheckDeviceStatusDto } from './dto/check-device-status.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('devices')
export class DevicesController {
    constructor(
        private readonly devicesService: DevicesService,
    ) { }

    @Post('add')
    @HttpCode(HttpStatus.CREATED)
    async addDevice(@Body() addDeviceDto: AddDeviceDto, @Request() req: any) {
        try {
            // Get shelterId from authenticated user token (from Authorization header)
            const shelterId = req.user?.shelterId;
            if (!shelterId) {
                throw new BadRequestException('Shelter ID not found in token. Only shelter users can create devices.');
            }
            // Pass shelterId separately to service (not in DTO to avoid validation issues)
            return await this.devicesService.addDevice(addDeviceDto, shelterId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Get()
    async findAll(@Request() req: any) {
        // Get shelterId from authenticated user token
        const shelterId = req.user?.shelterId;
        if (!shelterId) {
            // Admin can see all devices
            return this.devicesService.findAll();
        }
        // Shelter users can only see their own devices
        return this.devicesService.findByShelter(shelterId);
    }

    @Get('series/:series')
    async findBySeries(@Param('series') series: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.devicesService.findBySeries(series, shelterId);
    }

    @Get('status')
    @HttpCode(HttpStatus.OK)
    async checkDeviceStatus(@Query('series') series: string) {
        try {
            if (!series) {
                throw new Error('Series parameter is required');
            }
            return await this.devicesService.checkDeviceStatus(series);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }
}

