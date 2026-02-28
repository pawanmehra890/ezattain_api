import {
    Controller,
    Post,
    Get,
    Put,
    Delete,
    Param,
    Body,
    Query,
    Request,
    HttpCode,
    HttpStatus,
    BadRequestException,
    UnauthorizedException,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { AddDeviceDto } from './dto/add-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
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
    async findAll(
        @Request() req: any,
        @Query('shelterId') shelterIdParam?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        // Get shelterId from authenticated user token
        const tokenShelterId = req.user?.shelterId;
        const userRole = req.user?.role;
        const isAdmin = userRole === 'admin';

        // Determine which shelterId to use
        let targetShelterId: string | undefined;

        if (shelterIdParam) {
            // Query param provided - use it
            // But for shelter users, validate it matches their token
            if (tokenShelterId && !isAdmin) {
                if (shelterIdParam !== tokenShelterId) {
                    throw new BadRequestException('You can only view devices for your own shelter');
                }
            }
            targetShelterId = shelterIdParam;
        } else if (tokenShelterId) {
            // No query param but token has shelterId - use token's shelterId
            targetShelterId = tokenShelterId;
        }

        const pageNum = parseInt(page || '1', 10) || 1;
        const limitNum = parseInt(limit || '15', 10) || 15;

        // If we have a target shelterId, filter by it
        if (targetShelterId) {
            return this.devicesService.findByShelter(targetShelterId, pageNum, limitNum);
        }

        // Admin / non-shelter without query param: get all devices
        return this.devicesService.findAll(undefined, pageNum, limitNum);
    }

    @Get('series/:series')
    async findBySeries(@Param('series') series: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.devicesService.findBySeries(series, shelterId);
    }

    @Get('status')
    @HttpCode(HttpStatus.OK)
    async checkDeviceStatus(@Query('series') series: string, @Request() req: any) {
        try {
            if (!series) {
                throw new Error('Series parameter is required');
            }
            // Get shelterId from token if available
            const shelterId = req.user?.shelterId;
            return await this.devicesService.checkDeviceStatus(series, shelterId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Put('update/:series')
    @HttpCode(HttpStatus.OK)
    async updateDevice(
        @Param('series') series: string,
        @Body() updateDeviceDto: UpdateDeviceDto,
        @Request() req: any,
    ) {
        try {
            // Only admin can update devices
            const userRole = req.user?.role;
            if (userRole !== 'admin') {
                throw new UnauthorizedException('Only admin users can update devices');
            }

            if (!series) {
                throw new BadRequestException('Series parameter is required');
            }

            return await this.devicesService.updateDevice(series, updateDeviceDto);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    // Admin only: Hard delete a device from the database
    @Delete(':series')
    @HttpCode(HttpStatus.OK)
    async hardDeleteDevice(
        @Param('series') series: string,
        @Request() req: any,
    ) {
        try {
            const userRole = req.user?.role;
            if (userRole !== 'admin') {
                throw new UnauthorizedException('Only admin users can delete devices');
            }

            if (!series) {
                throw new BadRequestException('Series parameter is required');
            }

            return await this.devicesService.hardDeleteDevice(series);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    // Shelter users: Request to delete a device (sends email to support)
    @Post(':series/delete-request')
    @HttpCode(HttpStatus.OK)
    async requestDeleteDevice(
        @Param('series') series: string,
        @Request() req: any,
    ) {
        try {
            const shelterId = req.user?.shelterId;
            const userRole = req.user?.role;

            if (!shelterId) {
                throw new BadRequestException('Shelter ID not found in token. Only shelter users can request device deletion.');
            }

            if (!series) {
                throw new BadRequestException('Series parameter is required');
            }

            return await this.devicesService.requestDeleteDevice(series, shelterId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }
}

