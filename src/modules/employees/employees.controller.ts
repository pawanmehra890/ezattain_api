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
  BadRequestException,
} from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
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
  ) {
    // Get shelterId from authenticated user token
    const tokenShelterId = req.user?.shelterId;

    // If user is a shelter (has shelterId in token), always restrict to that shelter
    if (tokenShelterId) {
      // Optional department filter
      return this.employeesService.findByShelter(
        tokenShelterId,
        departmentIdParam,
      );
    }

    // Admin / non-shelter: can filter by shelterId and/or departmentId from query
    return this.employeesService.findAll(shelterIdParam, departmentIdParam);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.employeesService.findOne(id, shelterId);
  }

  @Get('email/:email')
  async findByEmail(@Param('email') email: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.employeesService.findByEmail(email, shelterId);
  }

  @Get('phone/:phone')
  async findByPhone(@Param('phone') phone: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.employeesService.findByPhone(phone, shelterId);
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

