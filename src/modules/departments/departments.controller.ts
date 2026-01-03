import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { DepartmentsService } from './departments.service';
import { DepartmentCronService } from './departments-cron.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('departments')
export class DepartmentsController {
    constructor(
        private readonly departmentsService: DepartmentsService,
        private readonly departmentCronService: DepartmentCronService,
    ) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async create(@Body() createDepartmentDto: CreateDepartmentDto) {
        return this.departmentsService.create(createDepartmentDto);
    }

    @Post('bulk')
    @HttpCode(HttpStatus.OK)
    async bulkCreate(@Body() bulkCreateDto: BulkCreateDepartmentDto) {
        return this.departmentsService.bulkCreate(bulkCreateDto);
    }

    @Get()
    async findAll() {
        return this.departmentsService.findAll();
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

