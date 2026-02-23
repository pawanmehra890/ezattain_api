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
    // Get shelterId from authenticated user token (from Authorization header)
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token. Only shelter users can create employees. Please ensure you are authenticated with a shelter token.');
    }
    // Pass shelterId separately to service (not in DTO to avoid validation issues)
    return this.employeesService.create(createEmployeeDto, shelterId);
  }

  @Get()
  async findAll(
    @Request() req: any,
    @Query('shelterId') shelterIdParam?: string,
    @Query('departmentId') departmentIdParam?: string,
    @Query('search') search?: string,
    @Query('isDeleted') isDeletedParam?: string,
  ) {
    // Get shelterId and role from authenticated user token
    const tokenShelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';

    // If user is a shelter (has shelterId in token), always restrict to that shelter
    if (tokenShelterId) {
      // Shelter users should NOT see deleted employees
      return this.employeesService.findByShelter(
        tokenShelterId,
        departmentIdParam,
        false,
        search,
      );
    }

    // Admin: parse isDeleted query param to determine which tab is active
    // isDeleted=true  => show ONLY deleted employees
    // isDeleted=false => show ONLY active employees (default)
    // no param        => default to active only
    const onlyDeleted = isAdmin && isDeletedParam === 'true';

    return this.employeesService.findAll(shelterIdParam, departmentIdParam, onlyDeleted, search);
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
  async getActiveEmployeeEmails(@Request() req: any, @Query('shelterId') shelterId?: string) {
    const userRole = req.user?.role;
    if (userRole !== 'admin') {
      throw new BadRequestException('Only admin can access active employee emails');
    }
    return this.employeesService.getActiveEmployeeEmails(shelterId);
  }

  @Get('email/:email')
  async findByEmail(@Param('email') email: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findByEmail(email, shelterId, isAdmin);
  }

  @Get('phone/:phone')
  async findByPhone(@Param('phone') phone: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findByPhone(phone, shelterId, isAdmin);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = userRole === 'admin';
    return this.employeesService.findOne(id, shelterId, isAdmin);
  }

  @Post('bulk-upload')
  @HttpCode(HttpStatus.OK)
  async bulkUpload(@Body() uploadExcelDto: UploadExcelDto, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new Error('Shelter ID not found in token. Only shelter users can upload employees.');
    }
    return this.employeesService.bulkUpload(uploadExcelDto, shelterId);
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
    const shelterId = req.user?.shelterId;
    // Shelter users can only update their own employees
    // Admin can update any employee
    return this.employeesService.update(id, updateEmployeeDto, shelterId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async softDelete(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    // Shelter users can only delete their own employees
    // Admin can delete any employee
    return this.employeesService.softDelete(id, shelterId);
  }
}

