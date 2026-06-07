import {
    Controller,
    Post,
    Get,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    HttpCode,
    HttpStatus,
    HttpException,
    BadRequestException,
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
import { CompanyCreateDepartmentDto } from './dto/company-create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { CreateDepartmentNameDto } from './dto/create-department-name.dto';
import { DepartmentNamesService } from './department-names.service';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';
import { Shelter } from '../shelters/entities/shelter.entity';

@ApiTags('Departments')
@ApiBearerAuth()
@Controller('departments')
@UseGuards(JwtAuthGuard)
export class DepartmentsController {
    constructor(
        private readonly departmentsService: DepartmentsService,
        private readonly departmentNamesService: DepartmentNamesService,
        private readonly departmentCronService: DepartmentCronService,
        @InjectRepository(Shelter) private readonly shelterRepo: Repository<Shelter>,
    ) { }

    @Post('sync-now')
    @UseGuards(RolesGuard)
    @Roles('admin', 'shelter')
    @HttpCode(HttpStatus.ACCEPTED)
    @ApiOperation({ summary: 'Manually trigger departments sync from external device API' })
    @ApiResponse({ status: 202, description: 'Sync started in background' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async syncNow(@Request() req: any) {
        const shelterId: string | undefined = req?.user?.shelterId || req?.body?.shelterId || undefined;
        const userId: string | undefined = req?.user?.userId || undefined;
        try {
            await this.departmentCronService.triggerSync(shelterId, userId);
            return { message: 'Departments sync completed', status: 'success' };
        } catch (err: any) {
            if (err?.message?.includes('400005') || err?.message?.toLowerCase().includes('rate limit') || err?.message?.toLowerCase().includes('too many requests')) {
                throw new HttpException('Yunatt rate limit hit — please wait 60 seconds before retrying.', HttpStatus.TOO_MANY_REQUESTS);
            }
            if (err?.message?.includes('already running') || err?.message?.includes('skipping')) {
                throw new HttpException('Sync is already running — please wait for it to complete.', HttpStatus.CONFLICT);
            }
            throw new HttpException(err?.message || 'Sync failed', HttpStatus.INTERNAL_SERVER_ERROR);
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
    async bulkCreate(@Body() bulkCreateDto: BulkCreateDepartmentDto, @Request() req?: any) {
        return this.departmentsService.bulkCreate(bulkCreateDto, req?.user?.shelterId, req?.user);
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
        return this.departmentsService.create(createDepartmentDto, shelterId, req.user);
    }

    @Post('company')
    @UseGuards(RolesGuard)
    @Roles('company')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create one or more departments for a company user',
        description:
            'Accepts a facilityId (mapped to shelterId) and an array of department rows. ' +
            'companyId is set from the JWT token.',
    })
    @ApiBody({ type: CompanyCreateDepartmentDto })
    @ApiResponse({ status: 201, description: 'Departments created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden — company role required' })
    async companyCreate(
        @Body() dto: CompanyCreateDepartmentDto,
        @Request() req: any,
    ) {
        const companyId: string = req.user?.userId;
        return this.departmentsService.companyCreateDepartments(dto, companyId);
    }

    @Patch('company/:id')
    @UseGuards(RolesGuard)
    @Roles('company')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Update a pending department created by the company user',
        description: 'Only pending (not-yet-synced) departments can be edited. The record must belong to the logged-in company user.',
    })
    @ApiParam({ name: 'id', description: 'MongoDB UUID of the department record', example: '522cfe94-05ba-475e-b0ea-de57ec3123bc' })
    @ApiBody({ type: UpdateDepartmentDto })
    @ApiResponse({ status: 200, description: 'Department updated successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden — not owner or already synced' })
    @ApiResponse({ status: 404, description: 'Department not found' })
    async companyUpdate(
        @Param('id') id: string,
        @Body() dto: UpdateDepartmentDto,
        @Request() req: any,
    ) {
        const companyId: string = req.user?.userId;
        return this.departmentsService.companyUpdateDepartment(id, dto, companyId);
    }

    @Get('names')
    @UseGuards(RolesGuard)
    @Roles('admin', 'company')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'List active department name options for dropdowns',
        description: 'Returns the master list of department names used when creating departments.',
    })
    @ApiResponse({ status: 200, description: 'List of active department names' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async getDepartmentNames() {
        return this.departmentNamesService.findAllActive();
    }

    @Post('names')
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a department name option (admin only)' })
    @ApiBody({ type: CreateDepartmentNameDto })
    @ApiResponse({ status: 201, description: 'Department name created' })
    @ApiResponse({ status: 400, description: 'Validation error or duplicate name' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async createDepartmentName(@Body() dto: CreateDepartmentNameDto) {
        return this.departmentNamesService.create(dto);
    }

    @Get('pending-facilities')
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get facilities that have pending department requests without departmentId',
        description: 'Returns facilities with at least one department where departmentId IS NULL. Admin only.',
    })
    @ApiResponse({ status: 200, description: 'List of facilities with pending departments' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden — admin role required' })
    async getPendingFacilities() {
        return this.departmentsService.getPendingFacilities();
    }

    @Get('pending-by-facility/:shelterId')
    @UseGuards(RolesGuard)
    @Roles('admin')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get all pending departments for a specific facility',
        description: 'Returns departments where departmentId IS NULL for the given shelterId. Admin only.',
    })
    @ApiParam({ name: 'shelterId', description: 'Facility (shelter) UUID', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @ApiResponse({ status: 200, description: 'List of pending departments for the facility' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden — admin role required' })
    async getPendingDepartmentsByFacility(@Param('shelterId') shelterId: string) {
        return this.departmentsService.getPendingDepartmentsByFacility(shelterId);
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
    @ApiOperation({ summary: 'List all departments (filtered by role: company sees own, shelter sees by customerId, admin sees all)' })
    @ApiQuery({ name: 'shelterId', required: false, description: 'Override shelter ID (admin)' })
    @ApiQuery({ name: 'customerId', required: false, description: 'Filter by numeric customer ID (used by company role when a facility is selected)' })
    @ApiResponse({ status: 200, description: 'Array of departments' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async findAll(
        @Request() req: any,
        @Query('shelterId') queryShelterId?: string,
        @Query('customerId') queryCustomerId?: string,
    ) {
        const role: string = req.user?.role;
        const userId: string = req.user?.userId;

        if (role === 'company') {
            if (queryShelterId) {
                const shelter = await this.shelterRepo.findOne({ where: { id: queryShelterId, companyId: userId } });
                if (!shelter) {
                    throw new BadRequestException('Shelter not found or does not belong to your company');
                }
                if (shelter.customerId) {
                    return this.departmentsService.findByCustomerId(parseInt(shelter.customerId, 10));
                }
            }
            if (queryCustomerId) {
                const cid = parseInt(queryCustomerId, 10);
                if (!isNaN(cid)) {
                    return this.departmentsService.findByCustomerId(cid);
                }
            }
            return this.departmentsService.findAll(undefined, userId);
        }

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

    @Delete('company/:id')
    @Roles('company')
    @ApiOperation({ summary: 'Delete a pending department' })
    @ApiParam({ name: 'id', description: 'Department database ID (UUID)' })
    @ApiResponse({ status: 200, description: 'Department deleted successfully' })
    @ApiResponse({ status: 403, description: 'Forbidden — company role required' })
    @ApiResponse({ status: 404, description: 'Department not found' })
    async companyDelete(
        @Param('id') id: string,
        @Request() req: any,
    ) {
        const companyId: string = req.user?.userId;
        return this.departmentsService.companyDeleteDepartment(id, companyId);
    }
}