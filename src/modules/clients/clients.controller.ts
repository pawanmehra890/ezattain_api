import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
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

    // Remove shelterId from DTO if present - service will get it from employee record
    delete createClientDto.shelterId;

    // Service will:
    // 1. Find the employee by employeeId
    // 2. Get the employee's shelterId (from employee record)
    // 3. Set both shelterId and createdByEmployeeId on the client
    // NOTE: shelterId is ONLY for our local database - NEVER sent to any external API
    return this.clientsService.create(createClientDto, employeeId);
  }

  // Shelter can see all clients from their employees, Employee can see only their own
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    // FILTERS COMMENTED OUT - Returns all clients without filtering
    // const userRole = req.user?.role;
    // const shelterId = req.user?.shelterId;
    // const employeeId = req.user?.employeeId; // Use employeeId, not userId

    // if (!shelterId) {
    //   throw new BadRequestException('Shelter ID not found in token');
    // }

    // if (userRole === 'staff') {
    //   // Employee: see only their own clients
    //   if (!employeeId) {
    //     throw new BadRequestException('Employee ID not found in token');
    //   }
    //   return this.clientsService.findByEmployee(employeeId, shelterId);
    // } else if (userRole === 'shelter') {
    //   // Shelter: see all clients from their employees
    //   return this.clientsService.findAllByShelter(shelterId);
    // } else {
    //   throw new ForbiddenException('Only shelter and staff users can view clients');
    // }

    // Return all clients without any filtering
    return this.clientsService.findAll();
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.findOneByEmployee(id, employeeId, shelterId);
    }

    // Shelter can see any client from their shelter
    return this.clientsService.findOne(id, shelterId);
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateData: Partial<CreateClientDto>,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.updateByEmployee(id, employeeId, shelterId, updateData);
    }

    // Shelter can update any client from their shelter
    return this.clientsService.update(id, shelterId, updateData);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // Use employeeId, not userId
    const userRole = req.user?.role;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    // If employee, verify the client belongs to them
    if (userRole === 'staff' && employeeId) {
      return this.clientsService.removeByEmployee(id, employeeId, shelterId);
    }

    // Shelter can delete any client from their shelter
    return this.clientsService.remove(id, shelterId);
  }

  @Post('remove')
  @HttpCode(HttpStatus.OK)
  async removeClient(@Body() removeClientDto: RemoveClientDto) {
    try {
      return await this.clientsService.removeClient(removeClientDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

