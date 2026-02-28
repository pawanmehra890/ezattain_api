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

    // Admin endpoint: Upload Excel with shelterId parameter
    // IMPORTANT: This must be defined BEFORE @Post('upload-excel') to avoid route conflicts
    @Post('admin/upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcelAdmin(@Body() uploadExcelAdminDto: UploadExcelAdminDto, @Request() req: any) {
        const userRole = req.user?.role;
        
        // Only admin users can access this endpoint
        if (userRole !== 'admin') {
            throw new BadRequestException('Only admin users can access this endpoint');
        }

        if (!uploadExcelAdminDto.shelterId) {
            throw new BadRequestException('Shelter ID is required');
        }

        // Create a DTO with just the file for the service method
        const uploadExcelDto: UploadExcelDto = {
            file: uploadExcelAdminDto.file,
        };

        return this.roomsService.uploadExcel(uploadExcelDto, uploadExcelAdminDto.shelterId);
    }

    @Post('upload-excel')
    @HttpCode(HttpStatus.OK)
    async uploadExcel(@Body() uploadExcelDto: UploadExcelDto, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        if (!shelterId) {
            throw new BadRequestException('Shelter ID not found in token. Only shelter users can upload rooms.');
        }
        return this.roomsService.uploadExcel(uploadExcelDto, shelterId);
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createRoomDto: CreateRoomDto, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        if (!shelterId) {
            throw new BadRequestException('Shelter ID not found in token. Only shelter users can create rooms.');
        }
        return this.roomsService.create(createRoomDto, shelterId);
    }

    @Get()
    async findAll(
        @Request() req: any,
        @Query('shelterId') shelterIdParam?: string,
        @Query('room') roomNumber?: string,
        @Query('status') status?: string,
        @Query('page') pageParam?: string,
        @Query('limit') limitParam?: string,
        @Query('noPagination') noPaginationParam?: string,
    ) {
        const tokenShelterId = req.user?.shelterId;
        const userRole = req.user?.role;
        const page = pageParam ? parseInt(pageParam, 10) : 1;
        const limit = limitParam ? parseInt(limitParam, 10) : 10;
        const noPagination = noPaginationParam === 'true';

        // If user is a shelter (has shelterId in token), always restrict to that shelter
        if (tokenShelterId) {
            // Shelter users can only see their own rooms (ignore query param if provided)
            return this.roomsService.findByShelter(tokenShelterId, roomNumber, status, page, limit, noPagination);
        }

        // Admin / non-shelter: can filter by shelterId from query param, or get all
        // Include shelter name for admin users
        const includeShelterName = userRole === 'admin';
        return this.roomsService.findAll(shelterIdParam, roomNumber, status, includeShelterName, page, limit, noPagination);
    }

    @Get('room-number/:roomNumber')
    async findByRoomNumber(@Param('roomNumber') roomNumber: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.findByRoomNumber(roomNumber, shelterId);
    }

    @Patch(':id')
    async update(@Param('id') id: string, @Body() updateData: Partial<CreateRoomDto>, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.update(id, updateData, shelterId);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    async remove(@Param('id') id: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.remove(id, shelterId);
    }

    // Delete individual bed - Check if active first
    @Delete(':roomId/beds/:bedNumber')
    @HttpCode(HttpStatus.OK)
    async deleteBed(
        @Param('roomId') roomId: string,
        @Param('bedNumber') bedNumber: string,
        @Request() req: any,
    ) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.deleteBed(roomId, bedNumber, shelterId);
    }

    // Delete room (group delete) - Check if any bed is active first
    @Delete(':roomId/room')
    @HttpCode(HttpStatus.OK)
    async deleteRoom(@Param('roomId') roomId: string, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.deleteRoom(roomId, shelterId);
    }

    // API 1: Create room with bed(s)
    @Post('with-bed')
    @HttpCode(HttpStatus.CREATED)
    async createRoomWithBed(@Body() createRoomWithBedDto: CreateRoomWithBedDto, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        if (!shelterId) {
            throw new BadRequestException('Shelter ID not found in token. Only shelter users can create rooms.');
        }
        return this.roomsService.createRoomWithBed(createRoomWithBedDto, shelterId);
    }

    // API 2: Add bed to existing room
    @Post(':id/beds')
    @HttpCode(HttpStatus.OK)
    async addBedToRoom(
        @Param('id') id: string,
        @Body() addBedToRoomDto: AddBedToRoomDto,
        @Request() req: any,
    ) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.addBedToRoom(id, addBedToRoomDto, shelterId);
    }

    // API 3: Update bed status (vacant/out of order)
    @Patch(':id/beds/status')
    @HttpCode(HttpStatus.OK)
    async updateBedStatus(
        @Param('id') id: string,
        @Body() updateBedStatusDto: UpdateBedStatusDto,
        @Request() req: any,
    ) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.updateBedStatus(id, updateBedStatusDto, shelterId);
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
        const shelterId = req.user?.shelterId;
        return this.roomsService.assignUserToBed(roomId, bedNumber, assignUserToBedDto, shelterId);
    }

    // API 5: Unassign user from bed
    @Delete(':roomId/beds/:bedNumber/assign')
    @HttpCode(HttpStatus.OK)
    async unassignUserFromBed(
        @Param('roomId') roomId: string,
        @Param('bedNumber') bedNumber: string,
        @Request() req: any,
    ) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.unassignUserFromBed(roomId, bedNumber, shelterId);
    }

    // API 6: Get all bed assignments with user details
    @Get('assignments')
    @HttpCode(HttpStatus.OK)
    async getAllBedAssignments(@Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.getAllBedAssignments(shelterId);
    }

    // API 7: Get all rooms with beds and their user assignments
    @Get('rooms-with-assignments')
    @HttpCode(HttpStatus.OK)
    async getAllRoomsWithBedAssignments(@Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.roomsService.getAllRoomsWithBedAssignments(shelterId);
    }

    // API 8: Get complete data - all rooms, all beds, and all user connections
    @Get('complete-data')
    @HttpCode(HttpStatus.OK)
    async getCompleteRoomBedUserData(
        @Request() req: any,
        @Query('shelterId') shelterIdParam?: string,
    ) {
        // If shelterId is provided in query, use it; otherwise use from token
        const shelterId = shelterIdParam || req.user?.shelterId;
        return this.roomsService.getCompleteRoomBedUserData(shelterId);
    }

    // API 9: Get all bedrooms (beds) with room information
    @Get('beds')
    @HttpCode(HttpStatus.OK)
    async getAllBedrooms(
        @Request() req: any,
        @Query('shelterId') shelterIdParam?: string,
    ) {
        // If shelterId is provided in query, use it; otherwise use from token
        const shelterId = shelterIdParam || req.user?.shelterId;
        return this.roomsService.getAllBedrooms(shelterId);
    }

    // API 10: Get all beds by shelter ID (new endpoint)
    @Get('shelter/:shelterId/beds')
    @HttpCode(HttpStatus.OK)
    async getAllBedsByShelterId(@Param('shelterId') shelterId: string) {
        if (!shelterId) {
            throw new BadRequestException('Shelter ID is required');
        }
        return this.roomsService.getAllBedrooms(shelterId);
    }

    // API 11: Get all clients that are NOT assigned to any bed
    @Get('unassigned-clients')
    @HttpCode(HttpStatus.OK)
    async getUnassignedClients(@Request() req: any) {
        const tokenShelterId = req.user?.shelterId;
        const userRole = req.user?.role;

        // Admin can see all unassigned clients, shelter/staff see only their shelter's
        if (userRole === 'admin') {
            return this.roomsService.getUnassignedClients();
        } else if (tokenShelterId) {
            return this.roomsService.getUnassignedClients(tokenShelterId);
        } else {
            throw new BadRequestException('Shelter ID not found in token');
        }
    }
}

