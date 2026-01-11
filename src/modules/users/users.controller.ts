import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersCronService } from './users-cron.service';
import { CreateUserDto } from './dto/create-user.dto';
import { BulkCreateUserDto } from './dto/bulk-create-user.dto';
import { AddUserDto } from './dto/add-user.dto';
import { RemoveUserDto } from './dto/remove-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersCronService: UsersCronService,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createUserDto: CreateUserDto) {
    return this.usersService.create(createUserDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateUserDto) {
    return this.usersService.bulkCreate(bulkCreateDto);
  }

  @Get()
  async findAll(
    @Request() req: any,
    @Query('shelterId') shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;

    if (userRole === 'admin') {
      // Admin can see all users, optionally filtered by shelterId
      return this.usersService.findAll(shelterIdParam);
    }

    if (!tokenShelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    if (userRole === 'staff') {
      // Employee: see only users they created (shelterId from token, ignore query param)
      if (!employeeId) {
        throw new BadRequestException('Employee ID not found in token');
      }
      return this.usersService.findByEmployee(employeeId, tokenShelterId);
    } else if (userRole === 'shelter') {
      // Shelter: see all users in their shelter (shelterId from token, ignore query param)
      return this.usersService.findByShelter(tokenShelterId);
    }

    throw new BadRequestException('Invalid user role');
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.usersService.findById(parseInt(id, 10));
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.usersService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('department/:departmentId')
  async findByDepartmentId(@Param('departmentId') departmentId: string) {
    return this.usersService.findByDepartmentId(parseInt(departmentId, 10));
  }

  @Get('staff-number/:staffNumber')
  async findByStaffNumber(@Param('staffNumber') staffNumber: string) {
    return this.usersService.findByStaffNumber(staffNumber);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    try {
      await this.usersCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('add')
  @HttpCode(HttpStatus.CREATED)
  async addUser(@Body() addUserDto: AddUserDto, @Request() req: any) {
    try {
      // Get shelterId and employeeId from token
      const shelterId = req.user?.shelterId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;

      // Only shelter and staff users can add users
      if (userRole !== 'shelter' && userRole !== 'staff') {
        throw new BadRequestException('Only shelter and staff users can add users');
      }

      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }

      return await this.usersService.addUser(addUserDto, shelterId, employeeId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('remove')
  @HttpCode(HttpStatus.OK)
  async removeUser(@Body() removeUserDto: RemoveUserDto) {
    try {
      return await this.usersService.removeUser(removeUserDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('update')
  @HttpCode(HttpStatus.OK)
  async updateUser(@Body() updateUserDto: UpdateUserDto) {
    try {
      return await this.usersService.updateUser(updateUserDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('bulk-upload')
  @HttpCode(HttpStatus.OK)
  async bulkUpload(@Body() uploadExcelDto: UploadExcelDto, @Request() req: any) {
    try {
      // Get shelterId and employeeId from token
      const shelterId = req.user?.shelterId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;

      // Only shelter and staff users can upload users
      if (userRole !== 'shelter' && userRole !== 'staff') {
        throw new BadRequestException('Only shelter and staff users can upload users');
      }

      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }

      return await this.usersService.bulkUpload(uploadExcelDto, shelterId, employeeId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

