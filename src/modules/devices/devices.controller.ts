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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { DevicesService } from './devices.service';
import { AddDeviceDto } from './dto/add-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';
import { isAdminRole } from '../../common/utils/role.utils';

@ApiTags('Devices')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
    constructor(private readonly devicesService: DevicesService) { }

    @Post('add')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Register a new device/machine. Shelter users use their token shelterId; company users pass facilityId in the body.' })
    @ApiBody({ type: AddDeviceDto })
    @ApiResponse({ status: 201, description: 'Device registered successfully' })
    @ApiResponse({ status: 400, description: 'Shelter/Facility ID missing' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async addDevice(@Body() addDeviceDto: AddDeviceDto, @Request() req: any) {
        try {
            const role: string = req.user?.role;
            let shelterId: string | undefined;
            let companyId: string | undefined;

            if (role === 'company') {
                // Company users must supply facilityId in the request body
                shelterId = (addDeviceDto as any).facilityId;
                companyId = req.user?.userId;
                if (!shelterId) throw new BadRequestException('facilityId is required for company users.');
            } else {
                shelterId = req.user?.shelterId;
                if (!shelterId) throw new BadRequestException('Shelter ID not found in token. Only shelter users can create devices.');
            }

            return await this.devicesService.addDevice(addDeviceDto, shelterId, companyId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Get('series/:series')
    @ApiOperation({ summary: 'Get a device by its series number' })
    @ApiParam({ name: 'series', description: 'Device series number', example: 'ABC123' })
    @ApiResponse({ status: 200, description: 'Device object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findBySeries(@Param('series') series: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.devicesService.findBySeries(series, shelterId);
    }

    @Get('status')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Check the online/offline status of a device by series number' })
    @ApiQuery({ name: 'series', required: true, description: 'Device series number', example: 'ABC123' })
    @ApiResponse({ status: 200, description: 'Device status object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async checkDeviceStatus(@Query('series') series: string, @Request() req: any) {
        try {
            if (!series) throw new Error('Series parameter is required');
            const shelterId = req.user?.shelterId;
            return await this.devicesService.checkDeviceStatus(series, shelterId);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Get()
    @ApiOperation({ summary: 'List all devices – company sees only their own; shelter users see only their own; admin sees all or filters by shelterId' })
    @ApiQuery({ name: 'shelterId', required: false, description: 'Filter by shelter ID (admin only)' })
    @ApiQuery({ name: 'page',      required: false, example: 1 })
    @ApiQuery({ name: 'limit',     required: false, example: 15 })
    @ApiResponse({ status: 200, description: 'Paginated list of devices' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findAll(@Request() req: any, @Query('shelterId') shelterIdParam?: string, @Query('page') page?: string, @Query('limit') limit?: string, @Query('sortBy') sortBy?: string, @Query('sortOrder') sortOrder?: string) {
        const role: string = req.user?.role;
        const userId: string = req.user?.userId;
        const tokenShelterId = req.user?.shelterId;
        const isAdmin = isAdminRole(role);
        const pageNum = parseInt(page || '1', 10) || 1;
        const limitNum = parseInt(limit || '15', 10) || 15;
        const sortDir = sortOrder === 'DESC' ? 'DESC' : 'ASC';

        // Company users: only see devices they registered, optionally scoped to a facility
        if (role === 'company') {
            return this.devicesService.findByCompany(userId, pageNum, limitNum, sortBy, sortDir, shelterIdParam || undefined);
        }

        let targetShelterId: string | undefined;
        if (shelterIdParam) {
            if (tokenShelterId && !isAdmin && shelterIdParam !== tokenShelterId) throw new BadRequestException('You can only view devices for your own shelter');
            targetShelterId = shelterIdParam;
        } else if (tokenShelterId) {
            targetShelterId = tokenShelterId;
        }
        if (targetShelterId) return this.devicesService.findByShelter(targetShelterId, pageNum, limitNum, sortBy, sortDir);
        return this.devicesService.findAll(undefined, pageNum, limitNum, sortBy, sortDir);
    }

    @Put('update/:series')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Update a device by series number (admin only)' })
    @ApiParam({ name: 'series', description: 'Device series number', example: 'ABC123' })
    @ApiBody({ type: UpdateDeviceDto })
    @ApiResponse({ status: 200, description: 'Device updated' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Only admin users can update devices' })
    async updateDevice(@Param('series') series: string, @Body() updateDeviceDto: UpdateDeviceDto, @Request() req: any) {
        try {
            if (!isAdminRole(req.user?.role)) throw new UnauthorizedException('Only admin users can update devices');
            if (!series) throw new BadRequestException('Series parameter is required');
            return await this.devicesService.updateDevice(series, updateDeviceDto);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Post(':series/delete-request')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Request deletion of a device (shelter only – sends email to support)' })
    @ApiParam({ name: 'series', description: 'Device series number', example: 'ABC123' })
    @ApiResponse({ status: 200, description: 'Deletion request submitted' })
    @ApiResponse({ status: 400, description: 'Shelter ID missing' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async requestDeleteDevice(@Param('series') series: string, @Request() req: any) {
        try {
            //const shelterId = req.user?.shelterId;
            //if (!shelterId) throw new BadRequestException('Shelter ID not found in token. Only shelter users can request device deletion.');
            if (!series) throw new BadRequestException('Series parameter is required');
            return await this.devicesService.requestDeleteDevice(series);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Delete(':series')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Hard-delete a device from the database (admin only)' })
    @ApiParam({ name: 'series', description: 'Device series number', example: 'ABC123' })
    @ApiResponse({ status: 200, description: 'Device deleted' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Only admin users can delete devices' })
    async hardDeleteDevice(@Param('series') series: string, @Request() req: any) {
        try {
            if (!isAdminRole(req.user?.role)) throw new UnauthorizedException('Only admin users can delete devices');
            if (!series) throw new BadRequestException('Series parameter is required');
            const deletedBy = req.user?.userId || req.user?.id;
            if (!deletedBy) throw new BadRequestException('User ID not found in token');
            return await this.devicesService.hardDeleteDevice(series, deletedBy);
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }
}
