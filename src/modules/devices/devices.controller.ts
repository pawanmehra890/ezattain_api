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
            // Get facilityId from authenticated user token (from Authorization header)
            const facilityId = req.user?.facilityId;
            if (!facilityId) {
                throw new BadRequestException('Facility ID not found in token. Only facility users can create devices.');
            }
            // Pass facilityId separately to service (not in DTO to avoid validation issues)
            return await this.devicesService.addDevice(addDeviceDto, facilityId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Get()
    async findAll(
        @Request() req: any,
        @Query('facilityId') facilityIdParam?: string,
    ) {
        // Get facilityId from authenticated user token
        const tokenFacilityId = req.user?.facilityId;
        const userRole = req.user?.role;
        const isAdmin = userRole === 'admin';

        // Determine which facilityId to use
        let targetFacilityId: string | undefined;

        if (facilityIdParam) {
            // Query param provided - use it
            // But for facility users, validate it matches their token
            if (tokenFacilityId && !isAdmin) {
                if (facilityIdParam !== tokenFacilityId) {
                    throw new BadRequestException('You can only view devices for your own facility');
                }
            }
            targetFacilityId = facilityIdParam;
        } else if (tokenFacilityId) {
            // No query param but token has facilityId - use token's facilityId
            targetFacilityId = tokenFacilityId;
        }

        // If we have a target facilityId, filter by it
        if (targetFacilityId) {
            return this.devicesService.findByFacility(targetFacilityId);
        }

        // Admin / non-facility without query param: get all devices
        return this.devicesService.findAll();
    }

    @Get('series/:series')
    async findBySeries(@Param('series') series: string, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.devicesService.findBySeries(series, facilityId);
    }

    @Get('status')
    @HttpCode(HttpStatus.OK)
    async checkDeviceStatus(@Query('series') series: string, @Request() req: any) {
        try {
            if (!series) {
                throw new Error('Series parameter is required');
            }
            // Get facilityId from token if available
            const facilityId = req.user?.facilityId;
            return await this.devicesService.checkDeviceStatus(series, facilityId);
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

    // Facility users: Request to delete a device (sends email to support)
    @Post(':series/delete-request')
    @HttpCode(HttpStatus.OK)
    async requestDeleteDevice(
        @Param('series') series: string,
        @Request() req: any,
    ) {
        try {
            const facilityId = req.user?.facilityId;
            const userRole = req.user?.role;

            if (!facilityId) {
                throw new BadRequestException('Facility ID not found in token. Only facility users can request device deletion.');
            }

            if (!series) {
                throw new BadRequestException('Series parameter is required');
            }

            return await this.devicesService.requestDeleteDevice(series, facilityId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }
}

