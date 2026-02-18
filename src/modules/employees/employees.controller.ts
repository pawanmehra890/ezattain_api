import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateEmployeeProfileDto } from './dto/update-employee-profile.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';

@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createEmployeeDto: CreateEmployeeDto, @Request() req: any) {
    // Get facilityId from authenticated user token (from Authorization header)
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token. Only facility users can create employees. Please ensure you are authenticated with a facility token.');
    }
    // Pass facilityId separately to service (not in DTO to avoid validation issues)
    return this.employeesService.create(createEmployeeDto, facilityId);
  }

  @Get()
  async findAll(
    @Request() req: any,
    @Query('facilityId') facilityIdParam?: string,
    @Query('departmentId') departmentIdParam?: string,
    @Query('search') search?: string,
  ) {
    // Get facilityId and role from authenticated user token
    const tokenFacilityId = req.user?.facilityId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';

    // If user is a facility (has facilityId in token), always restrict to that facility
    if (tokenFacilityId) {
      // Optional department and search filters (search in phone and email)
      // Facility users should NOT see deleted employees
      return this.employeesService.findByFacility(
        tokenFacilityId,
        departmentIdParam,
        false, // showDeleted = false for facility users
        search,
      );
    }

    // Admin / non-facility: can filter by facilityId, departmentId, and/or search from query
    // Admin can see ALL employees including deleted
    return this.employeesService.findAll(facilityIdParam, departmentIdParam, isAdmin, search);
  }

  // Get employee data (employee only - using token)
  // IMPORTANT: This must be defined BEFORE @Get(':id') to avoid route conflicts
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getEmployeeData(@Request() req: any) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'staff') {
      throw new BadRequestException('Only employee users can access this endpoint');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.employeesService.getEmployeeData(userEmail);
  }

  /**
   * Get all active employee emails (admin only).
   * IMPORTANT: Must be defined BEFORE @Get(':id') so "active-emails" is not captured as id.
   */
  @Get('active-emails')
  @HttpCode(HttpStatus.OK)
  async getActiveEmployeeEmails(@Request() req: any, @Query('facilityId') facilityId?: string) {
    const userRole = req.user?.role;
    if (userRole !== 'admin') {
      throw new BadRequestException('Only admin can access active employee emails');
    }
    return this.employeesService.getActiveEmployeeEmails(facilityId);
  }

  @Get('email/:email')
  async findByEmail(@Param('email') email: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findByEmail(email, facilityId, isAdmin);
  }

  @Get('phone/:phone')
  async findByPhone(@Param('phone') phone: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findByPhone(phone, facilityId, isAdmin);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findOne(id, facilityId, isAdmin);
  }

  @Post('bulk-upload')
  @HttpCode(HttpStatus.OK)
  async bulkUpload(@Body() uploadExcelDto: UploadExcelDto, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    if (!facilityId) {
      throw new Error('Facility ID not found in token. Only facility users can upload employees.');
    }
    return this.employeesService.bulkUpload(uploadExcelDto, facilityId);
  }

  // Update employee profile (employee only - using token)
  // IMPORTANT: This must be defined BEFORE @Put(':id') to avoid route conflicts
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  async updateEmployeeProfile(@Request() req: any, @Body() updateProfileDto: UpdateEmployeeProfileDto) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== 'staff') {
      throw new BadRequestException('Only employee users can update their profile');
    }

    if (!userEmail) {
      throw new BadRequestException('Email not found in token');
    }

    return this.employeesService.updateEmployeeProfile(userEmail, updateProfileDto);
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
    @Request() req: any,
  ) {
    const facilityId = req.user?.facilityId;
    // Facility users can only update their own employees
    // Admin can update any employee
    return this.employeesService.update(id, updateEmployeeDto, facilityId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async softDelete(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    // Facility users can only delete their own employees
    // Admin can delete any employee
    return this.employeesService.softDelete(id, facilityId);
  }
}

