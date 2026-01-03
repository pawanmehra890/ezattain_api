import {
  Controller,
  Get,
  Post,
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
  async findAll(@Request() req: any) {
    // Get shelterId from authenticated user token
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      // Admin can see all employees
      return this.employeesService.findAll();
    }
    // Shelter users can only see their own employees
    return this.employeesService.findByShelter(shelterId);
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
}

