import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    Delete,
    Patch,
    Query,
    Request,
    HttpCode,
    HttpStatus,
    BadRequestException,
} from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { CreateRoomWithBedDto } from './dto/create-room-with-bed.dto';
import { AddBedToRoomDto } from './dto/add-bed-to-room.dto';
import { UpdateBedStatusDto } from './dto/update-bed-status.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { UploadExcelAdminDto } from './dto/upload-excel-admin.dto';
import { AssignUserToBedDto } from './dto/assign-user-to-bed.dto';

@Controller('rooms')
export class RoomsController {
    constructor(private readonly roomsService: RoomsService) { }

    // Admin endpoint: Upload Excel with facilityId parameter
    // IMPORTANT: This must be defined BEFORE @Post('upload-excel') to avoid route conflicts
    @Post('admin/upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcelAdmin(@Body() uploadExcelAdminDto: UploadExcelAdminDto, @Request() req: any) {
        const userRole = req.user?.role;
        
        // Only admin users can access this endpoint
        if (userRole !== 'admin') {
            throw new BadRequestException('Only admin users can access this endpoint');
        }

        if (!uploadExcelAdminDto.facilityId) {
            throw new BadRequestException('Facility ID is required');
        }

        // Create a DTO with just the file for the service method
        const uploadExcelDto: UploadExcelDto = {
            file: uploadExcelAdminDto.file,
        };

        return this.roomsService.uploadExcel(uploadExcelDto, uploadExcelAdminDto.facilityId);
    }

    @Post('upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcel(@Body() uploadExcelDto: UploadExcelDto, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        if (!facilityId) {
            throw new BadRequestException('Facility ID not found in token. Only facility users can upload rooms.');
        }
        return this.roomsService.uploadExcel(uploadExcelDto, facilityId);
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createRoomDto: CreateRoomDto, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        if (!facilityId) {
            throw new BadRequestException('Facility ID not found in token. Only facility users can create rooms.');
        }
        return this.roomsService.create(createRoomDto, facilityId);
    }

    @Get()
    async findAll(
        @Request() req: any,
        @Query('facilityId') facilityIdParam?: string,
        @Query('room') roomNumber?: string,
        @Query('status') status?: string,
    ) {
        const tokenFacilityId = req.user?.facilityId;
        const userRole = req.user?.role;

        // If user is a facility (has facilityId in token), always restrict to that facility
        if (tokenFacilityId) {
            // Facility users can only see their own rooms (ignore query param if provided)
            return this.roomsService.findByFacility(tokenFacilityId, roomNumber, status);
        }

        // Admin / non-facility: can filter by facilityId from query param, or get all
        // Include facility name for admin users
        const includeFacilityName = userRole === 'admin';
        return this.roomsService.findAll(facilityIdParam, roomNumber, status, includeFacilityName);
    }

    @Get('room-number/:roomNumber')
    async findByRoomNumber(@Param('roomNumber') roomNumber: string, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.findByRoomNumber(roomNumber, facilityId);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateData: Partial<CreateRoomDto>, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.update(id, updateData, facilityId);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    async remove(@Param('id') id: string, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.remove(id, facilityId);
    }

    // Delete individual bed - Check if active first
    @Delete(':roomId/beds/:bedNumber')
    @HttpCode(HttpStatus.OK)
    async deleteBed(
        @Param('roomId') roomId: string,
        @Param('bedNumber') bedNumber: string,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.deleteBed(roomId, bedNumber, facilityId);
    }

    // Delete room (group delete) - Check if any bed is active first
    @Delete(':roomId/room')
    @HttpCode(HttpStatus.OK)
    async deleteRoom(@Param('roomId') roomId: string, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.deleteRoom(roomId, facilityId);
    }

    // API 1: Create room with bed(s)
    @Post('with-bed')
    @HttpCode(HttpStatus.CREATED)
    async createRoomWithBed(@Body() createRoomWithBedDto: CreateRoomWithBedDto, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        if (!facilityId) {
            throw new BadRequestException('Facility ID not found in token. Only facility users can create rooms.');
        }
        return this.roomsService.createRoomWithBed(createRoomWithBedDto, facilityId);
    }

    // API 2: Add bed to existing room
    @Post(':id/beds')
    @HttpCode(HttpStatus.OK)
    async addBedToRoom(
        @Param('id') id: string,
        @Body() addBedToRoomDto: AddBedToRoomDto,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.addBedToRoom(id, addBedToRoomDto, facilityId);
    }

    // API 3: Update bed status (vacant/out of order)
    @Patch(':id/beds/status')
    @HttpCode(HttpStatus.OK)
    async updateBedStatus(
        @Param('id') id: string,
        @Body() updateBedStatusDto: UpdateBedStatusDto,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.updateBedStatus(id, updateBedStatusDto, facilityId);
    }

    // API 4: Assign user to bed
    @Post(':roomId/beds/:bedNumber/assign')
    @HttpCode(HttpStatus.OK)
    async assignUserToBed(
        @Param('roomId') roomId: string,
        @Param('bedNumber') bedNumber: string,
        @Body() assignUserToBedDto: AssignUserToBedDto,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.assignUserToBed(roomId, bedNumber, assignUserToBedDto, facilityId);
    }

    // API 5: Unassign user from bed
    @Delete(':roomId/beds/:bedNumber/assign')
    @HttpCode(HttpStatus.OK)
    async unassignUserFromBed(
        @Param('roomId') roomId: string,
        @Param('bedNumber') bedNumber: string,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.unassignUserFromBed(roomId, bedNumber, facilityId);
    }

    // API 6: Get all bed assignments with user details
    @Get('assignments')
    @HttpCode(HttpStatus.OK)
    async getAllBedAssignments(@Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.getAllBedAssignments(facilityId);
    }

    // API 7: Get all rooms with beds and their user assignments
    @Get('rooms-with-assignments')
    @HttpCode(HttpStatus.OK)
    async getAllRoomsWithBedAssignments(@Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.roomsService.getAllRoomsWithBedAssignments(facilityId);
    }

    // API 8: Get complete data - all rooms, all beds, and all user connections
    @Get('complete-data')
    @HttpCode(HttpStatus.OK)
    async getCompleteRoomBedUserData(
        @Request() req: any,
        @Query('facilityId') facilityIdParam?: string,
    ) {
        // If facilityId is provided in query, use it; otherwise use from token
        const facilityId = facilityIdParam || req.user?.facilityId;
        return this.roomsService.getCompleteRoomBedUserData(facilityId);
    }

    // API 9: Get all bedrooms (beds) with room information
    @Get('beds')
    @HttpCode(HttpStatus.OK)
    async getAllBedrooms(
        @Request() req: any,
        @Query('facilityId') facilityIdParam?: string,
    ) {
        // If facilityId is provided in query, use it; otherwise use from token
        const facilityId = facilityIdParam || req.user?.facilityId;
        return this.roomsService.getAllBedrooms(facilityId);
    }

    // API 10: Get all beds by facility ID (new endpoint)
    @Get('facility/:facilityId/beds')
    @HttpCode(HttpStatus.OK)
    async getAllBedsByFacilityId(@Param('facilityId') facilityId: string) {
        if (!facilityId) {
            throw new BadRequestException('Facility ID is required');
        }
        return this.roomsService.getAllBedrooms(facilityId);
    }

    // API 11: Get all clients that are NOT assigned to any bed
    @Get('unassigned-clients')
    @HttpCode(HttpStatus.OK)
    async getUnassignedClients(@Request() req: any) {
        const tokenFacilityId = req.user?.facilityId;
        const userRole = req.user?.role;

        // Admin can see all unassigned clients, facility/staff see only their facility's
        if (userRole === 'admin') {
            return this.roomsService.getUnassignedClients();
        } else if (tokenFacilityId) {
            return this.roomsService.getUnassignedClients(tokenFacilityId);
        } else {
            throw new BadRequestException('Facility ID not found in token');
        }
    }
}

