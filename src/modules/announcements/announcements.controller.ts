import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    Request,
    HttpCode,
    HttpStatus,
    UseGuards,
    BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';

@Controller('announcements')
@UseGuards(JwtAuthGuard)
export class AnnouncementsController {
    constructor(private readonly announcementsService: AnnouncementsService) { }

    /**
     * Create a new announcement and send emails
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(
        @Body() createAnnouncementDto: CreateAnnouncementDto,
        @Request() req: any,
    ) {
        const facilityId = req.user?.facilityId;
        const userId = req.user?.userId;

        return this.announcementsService.create(
            createAnnouncementDto,
            facilityId,
            userId,
        );
    }

    /**
     * Get all announcements with pagination and date filters
     * Query params: page, limit, startDate, endDate, facilityId (admin only)
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async findAll(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('facilityId') facilityIdParam?: string,
    ) {
        const userRole = req.user?.role;
        const tokenFacilityId = req.user?.facilityId;

        const pageNum = page ? parseInt(page, 10) : 1;
        const limitNum = limit ? parseInt(limit, 10) : 10;

        // Validate pagination parameters
        if (pageNum < 1 || limitNum < 1) {
            throw new BadRequestException('Page and limit must be positive numbers');
        }

        // Admin can filter by facilityId query param, or see all if not provided
        // Facility users always see only their own announcements (from token)
        let filterFacilityId: string | undefined;
        if (userRole === 'admin') {
            filterFacilityId = facilityIdParam;
        } else {
            filterFacilityId = tokenFacilityId;
        }

        return this.announcementsService.findAll(
            filterFacilityId,
            pageNum,
            limitNum,
            startDate,
            endDate,
        );
    }

    /**
     * Get a single announcement by ID
     */
    @Get(':id')
    @HttpCode(HttpStatus.OK)
    async findOne(@Param('id') id: string, @Request() req: any) {
        const userRole = req.user?.role;
        const facilityId = req.user?.facilityId;

        // Admin can see any announcement, facility users see only their own
        const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

        return this.announcementsService.findOne(id, filterFacilityId);
    }

    /**
     * Update an announcement and send emails
     */
    @Put(':id')
    @HttpCode(HttpStatus.OK)
    async update(
        @Param('id') id: string,
        @Body() updateAnnouncementDto: UpdateAnnouncementDto,
        @Request() req: any,
    ) {
        const userRole = req.user?.role;
        const facilityId = req.user?.facilityId;

        // Admin can update any announcement, facility users can update only their own
        const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

        return this.announcementsService.update(
            id,
            updateAnnouncementDto,
            filterFacilityId,
        );
    }

    /**
     * Delete an announcement
     */
    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    async remove(@Param('id') id: string, @Request() req: any) {
        const userRole = req.user?.role;
        const facilityId = req.user?.facilityId;

        // Admin can delete any announcement, facility users can delete only their own
        const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

        return this.announcementsService.remove(id, filterFacilityId);
    }
}
