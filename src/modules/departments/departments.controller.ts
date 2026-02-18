import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    HttpCode,
    HttpStatus,
    UseGuards,
    Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { DepartmentsService } from './departments.service';
import { DepartmentCronService } from './departments-cron.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('departments')
@UseGuards(JwtAuthGuard)
export class DepartmentsController {
    constructor(
        private readonly departmentsService: DepartmentsService,
        private readonly departmentCronService: DepartmentCronService,
    ) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createDepartmentDto: CreateDepartmentDto, @Request() req: any) {
        const facilityId = req.user?.facilityId;
        return this.departmentsService.create(createDepartmentDto, facilityId);
    }

    @Post('bulk')
    @HttpCode(HttpStatus.OK)
    async bulkCreate(@Body() bulkCreateDto: BulkCreateDepartmentDto) {
        return this.departmentsService.bulkCreate(bulkCreateDto);
    }

    @Get()
    async findAll(@Request() req: any) {
        const facilityId = req.user?.facilityId;
        // Admin (no facilityId) sees all, Facility user sees only theirs
        return this.departmentsService.findAll(facilityId);
    }

    @Get(':id')
    async findById(@Param('id') id: string) {
        return this.departmentsService.findById(parseInt(id, 10));
    }

    @Get('customer/:customerId')
    async findByCustomerId(@Param('customerId') customerId: string) {
        return this.departmentsService.findByCustomerId(parseInt(customerId, 10));
    }

    @Post('sync-now')
    @HttpCode(HttpStatus.OK)
    async syncNow() {
        try {
            await this.departmentCronService.triggerSync();
            return { message: 'Sync triggered successfully' };
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }
}

