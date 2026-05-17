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
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { isAdminRole } from '../../common/utils/role.utils';

@ApiTags('Announcements')
@ApiBearerAuth()
@Controller('announcements')
@UseGuards(JwtAuthGuard)
export class AnnouncementsController {
    constructor(private readonly announcementsService: AnnouncementsService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create an announcement and send emails to recipients' })
    @ApiBody({ type: CreateAnnouncementDto })
    @ApiResponse({ status: 201, description: 'Announcement created and emails sent' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async create(@Body() createAnnouncementDto: CreateAnnouncementDto, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        const userId = req.user?.userId;
        return this.announcementsService.create(createAnnouncementDto, shelterId, userId);
    }

    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'List announcements – admin can filter by shelterId; shelter users see their own' })
    @ApiQuery({ name: 'page',      required: false, example: 1 })
    @ApiQuery({ name: 'limit',     required: false, example: 10 })
    @ApiQuery({ name: 'startDate', required: false, example: '2024-01-01', description: 'Filter from date (YYYY-MM-DD)' })
    @ApiQuery({ name: 'endDate',   required: false, example: '2024-12-31', description: 'Filter to date (YYYY-MM-DD)' })
    @ApiQuery({ name: 'shelterId', required: false, description: 'Filter by shelter ID (admin only)' })
    @ApiResponse({ status: 200, description: 'Paginated announcements list' })
    @ApiResponse({ status: 400, description: 'Invalid pagination params' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findAll(
        @Request() req: any,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('shelterId') shelterIdParam?: string,
        @Query('sortBy') sortBy?: string,
        @Query('sortOrder') sortOrder?: string,
    ) {
        const userRole = req.user?.role;
        const tokenShelterId = req.user?.shelterId;
        const pageNum = page ? parseInt(page, 10) : 1;
        const limitNum = limit ? parseInt(limit, 10) : 10;
        if (pageNum < 1 || limitNum < 1) {
            throw new BadRequestException('Page and limit must be positive numbers');
        }
        const filterShelterId = isAdminRole(userRole)
            ? shelterIdParam
            : userRole === 'company'
                ? (shelterIdParam || tokenShelterId)
                : tokenShelterId;
        const sortDir = sortOrder === 'ASC' ? 'ASC' : 'DESC';
        return this.announcementsService.findAll(filterShelterId, pageNum, limitNum, startDate, endDate, sortBy, sortDir);
    }

    @Get(':id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Get a single announcement by ID' })
    @ApiParam({ name: 'id', description: 'Announcement UUID' })
    @ApiResponse({ status: 200, description: 'Announcement object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findOne(@Param('id') id: string, @Request() req: any) {
        const userRole = req.user?.role;
        const shelterId = req.user?.shelterId;
        const filterShelterId = isAdminRole(userRole) ? undefined : shelterId;
        return this.announcementsService.findOne(id, filterShelterId);
    }

    @Put(':id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Update an announcement and re-send notification emails' })
    @ApiParam({ name: 'id', description: 'Announcement UUID' })
    @ApiBody({ type: UpdateAnnouncementDto })
    @ApiResponse({ status: 200, description: 'Announcement updated' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async update(@Param('id') id: string, @Body() updateAnnouncementDto: UpdateAnnouncementDto, @Request() req: any) {
        const userRole = req.user?.role;
        const shelterId = req.user?.shelterId;
        const filterShelterId = isAdminRole(userRole) ? undefined : shelterId;
        return this.announcementsService.update(id, updateAnnouncementDto, filterShelterId);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Delete an announcement' })
    @ApiParam({ name: 'id', description: 'Announcement UUID' })
    @ApiResponse({ status: 200, description: 'Announcement deleted' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async remove(@Param('id') id: string, @Request() req: any) {
        const userRole = req.user?.role;
        const shelterId = req.user?.shelterId;
        const filterShelterId = isAdminRole(userRole) ? undefined : shelterId;
        return this.announcementsService.remove(id, filterShelterId);
    }
}
