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
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { ClientsService } from './clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { RemoveClientDto } from './dto/remove-client.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) { }

  // Only employees can create clients
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createClientDto: CreateClientDto, @Request() req: any) {
    // Only employees (staff role) can create clients
    if (req.user?.role !== 'staff') {
      throw new ForbiddenException('Only employees can create clients');
    }

    // Get employeeId from token
    const employeeId = req.user?.employeeId; // Use employeeId, not userId

    if (!employeeId) {
      throw new BadRequestException('Employee ID not found in token');
    }

    // Remove facilityId from DTO if present - service will get it from employee record
    delete createClientDto.facilityId;

    // Service will:
    // 1. Find the employee by employeeId
    // 2. Get the employee's facilityId (from employee record)
    // 3. Set both facilityId and createdByEmployeeId on the client
    // NOTE: facilityId is ONLY for our local database - NEVER sent to any external API
    return this.clientsService.create(createClientDto, employeeId);
  }

  // Facility can see all clients from their employees, Employee can see only their own
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Request() req: any,
    @Query('facilityId') facilityIdParam?: string,
    @Query('search') search?: string,
  ) {
    // If no query parameters provided, return all clients (for reset functionality)
    if (!facilityIdParam && !search) {
      return this.clientsService.findAll();
    }

    // If query parameters are provided, apply filters
    return this.clientsService.findAll(facilityIdParam, search);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.findOneByEmployee(id, employeeId, facilityId);
    }

    // Facility can see any client from their facility
    return this.clientsService.findOne(id, facilityId);
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateData: Partial<CreateClientDto>,
    @Request() req: any,
  ) {
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.updateByEmployee(id, employeeId, facilityId, updateData);
    }

    // Facility can update any client from their facility
    return this.clientsService.update(id, facilityId, updateData);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.removeByEmployee(id, employeeId, facilityId);
    }

    // Facility can delete any client from their facility
    return this.clientsService.remove(id, facilityId);
  }

  @Post('remove')
  @HttpCode(HttpStatus.OK)
  async removeClient(@Body() removeClientDto: RemoveClientDto, @Request() req: any) {
    try {
      // Get facilityId from token if available
      const facilityId = req.user?.facilityId;
      return await this.clientsService.removeClient(removeClientDto, facilityId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

