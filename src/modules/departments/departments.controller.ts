import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    Query,
    HttpCode,
    HttpStatus,
    UseGuards,
    Request,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { DepartmentsService } from './departments.service';
import { DepartmentCronService } from './departments-cron.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';
import { Shelter } from '../shelters/entities/shelter.entity';

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
@UseGuards(JwtAuthGuard)
export class DepartmentsController {
    constructor(
        private readonly departmentsService: DepartmentsService,
        private readonly departmentCronService: DepartmentCronService,
        @InjectRepository(Shelter) private readonly shelterRepo: Repository<Shelter>,
    ) { }

    @Post('sync-now')
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Manually trigger departments sync from external device API' })
    @ApiResponse({ status: 200, description: 'Sync triggered successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async syncNow() {
        try {
            await this.departmentCronService.triggerSync();
            return { message: 'Sync triggered successfully' };
        } catch (error) {
            throw ApiErrorHandler.handleSyncError(error);
        }
    }

    @Post('bulk')
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Bulk-create department records (device sync use)' })
    @ApiBody({ type: BulkCreateDepartmentDto })
    @ApiResponse({ status: 200, description: 'Departments created' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async bulkCreate(@Body() bulkCreateDto: BulkCreateDepartmentDto) {
        return this.departmentsService.bulkCreate(bulkCreateDto);
    }

    @Post()
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a single department (shelter-scoped from token)' })
    @ApiBody({ type: CreateDepartmentDto })
    @ApiResponse({ status: 201, description: 'Department created' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async create(@Body() createDepartmentDto: CreateDepartmentDto, @Request() req: any) {
        const shelterId = req.user?.shelterId;
        return this.departmentsService.create(createDepartmentDto, shelterId);
    }

    @Get('customer/:customerId')
    @ApiOperation({ summary: 'Get departments for a specific customer ID' })
    @ApiParam({ name: 'customerId', description: 'Numeric customer ID', example: '99' })
    @ApiResponse({ status: 200, description: 'Array of departments' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findByCustomerId(@Param('customerId') customerId: string) {
        return this.departmentsService.findByCustomerId(parseInt(customerId, 10));
    }

    @Get()
    @ApiOperation({ summary: 'List all departments (filtered by shelter customer ID if token has shelterId)' })
    @ApiQuery({ name: 'shelterId', required: false, description: 'Override shelter ID (admin)' })
    @ApiResponse({ status: 200, description: 'Array of departments' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findAll(@Request() req: any, @Query('shelterId') queryShelterId?: string) {
        const userShelterId = req.user?.shelterId;
        const shelterId = userShelterId || queryShelterId || undefined;
        if (shelterId) {
            const shelter = await this.shelterRepo.findOneBy({ id: shelterId });
            if (shelter?.customerId) {
                return this.departmentsService.findByCustomerId(parseInt(shelter.customerId, 10));
            }
        }
        return this.departmentsService.findAll();
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a single department by numeric ID' })
    @ApiParam({ name: 'id', description: 'Numeric department ID', example: '5' })
    @ApiResponse({ status: 200, description: 'Department object' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findById(@Param('id') id: string) {
        return this.departmentsService.findById(parseInt(id, 10));
    }
}
