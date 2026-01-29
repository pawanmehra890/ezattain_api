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
        const shelterId = req.user?.shelterId;
        const userId = req.user?.userId;

        return this.announcementsService.create(
            createAnnouncementDto,
            shelterId,
            userId,
        );
    }

    /**
     * Get all announcements with pagination and date filters
     * Query params: page, limit, startDate, endDate, shelterId (admin only)
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    async findAll(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('shelterId') shelterIdParam?: string,
    ) {
        const userRole = req.user?.role;
        const tokenShelterId = req.user?.shelterId;

        const pageNum = page ? parseInt(page, 10) : 1;
        const limitNum = limit ? parseInt(limit, 10) : 10;

        // Validate pagination parameters
        if (pageNum < 1 || limitNum < 1) {
            throw new BadRequestException('Page and limit must be positive numbers');
        }

        // Admin can filter by shelterId query param, or see all if not provided
        // Shelter users always see only their own announcements (from token)
        let filterShelterId: string | undefined;
        if (userRole === 'admin') {
            filterShelterId = shelterIdParam;
        } else {
            filterShelterId = tokenShelterId;
        }

        return this.announcementsService.findAll(
            filterShelterId,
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
        const shelterId = req.user?.shelterId;

        // Admin can see any announcement, shelter users see only their own
        const filterShelterId = userRole === 'admin' ? undefined : shelterId;

        return this.announcementsService.findOne(id, filterShelterId);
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
        const shelterId = req.user?.shelterId;

        // Admin can update any announcement, shelter users can update only their own
        const filterShelterId = userRole === 'admin' ? undefined : shelterId;

        return this.announcementsService.update(
            id,
            updateAnnouncementDto,
            filterShelterId,
        );
    }

    /**
     * Delete an announcement
     */
    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    async remove(@Param('id') id: string, @Request() req: any) {
        const userRole = req.user?.role;
        const shelterId = req.user?.shelterId;

        // Admin can delete any announcement, shelter users can delete only their own
        const filterShelterId = userRole === 'admin' ? undefined : shelterId;

        return this.announcementsService.remove(id, filterShelterId);
    }
}
