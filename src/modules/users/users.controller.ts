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
    @Query('facilityId') facilityIdParam?: string,
    @Query('clientId') clientId?: string,
    @Query('mobile') mobile?: string,
    @Query('roomNumber') roomNumber?: string,
    @Query('search') search?: string,
    @Query('pageNum') pageNum?: string,
    @Query('limit') limit?: string,
  ) {
    const userRole = req.user?.role;
    const tokenFacilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId;

    // Parse pagination parameters
    const page = pageNum ? parseInt(pageNum, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;

    if (userRole === 'admin') {
      // Admin can see all users, optionally filtered by facilityId, clientId, mobile, roomNumber, search
      return this.usersService.findAll(facilityIdParam, clientId, mobile, roomNumber, search, page, limitNum);
    }

    if (!tokenFacilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    if (userRole === 'staff') {
      // Employee: see all users in their facility (facilityId from token, ignore query param)
      // Changed: Employees now see all facility clients, not just the ones they created
      return this.usersService.findByFacility(tokenFacilityId, clientId, mobile, roomNumber, search, page, limitNum);
    } else if (userRole === 'facility') {
      // Facility: see all users in their facility (facilityId from token, ignore query param)
      return this.usersService.findByFacility(tokenFacilityId, clientId, mobile, roomNumber, search, page, limitNum);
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

  @Get('bed-history/client/:clientId')
  async getBedHistoryByClientId(
    @Param('clientId') clientId: string,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const tokenFacilityId = req.user?.facilityId;

    // Admin, facility, and staff can access bed history
    if (userRole !== 'admin' && userRole !== 'facility' && userRole !== 'staff') {
      throw new BadRequestException('Only admin, facility, and staff users can access bed history');
    }

    // Admin can access any client (no facilityId restriction)
    // Facility and staff need facilityId
    if (userRole !== 'admin' && !tokenFacilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    // Pass facilityId for facility/staff, undefined for admin
    return this.usersService.getBedHistoryByClientId(clientId, userRole === 'admin' ? undefined : tokenFacilityId);
  }

  @Get('bed-history/enroll/:enrollId')
  async getBedHistoryByEnrollId(
    @Param('enrollId') enrollId: string,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const tokenFacilityId = req.user?.facilityId;

    // Admin, facility, and staff can access bed history
    if (userRole !== 'admin' && userRole !== 'facility' && userRole !== 'staff') {
      throw new BadRequestException('Only admin, facility, and staff users can access bed history');
    }

    // Admin can access any user (no facilityId restriction)
    // Facility and staff need facilityId
    if (userRole !== 'admin' && !tokenFacilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    // Pass facilityId for facility/staff, undefined for admin
    return this.usersService.getBedHistoryByEnrollId(enrollId, userRole === 'admin' ? undefined : tokenFacilityId);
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
      // Get facilityId and employeeId from token
      const facilityId = req.user?.facilityId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;

      // Only facility and staff users can add users
      if (userRole !== 'facility' && userRole !== 'staff') {
        throw new BadRequestException('Only facility and staff users can add users');
      }

      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }

      return await this.usersService.addUser(addUserDto, facilityId, employeeId);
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
      // Get facilityId and employeeId from token
      const facilityId = req.user?.facilityId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;

      // Only facility and staff users can upload users
      if (userRole !== 'facility' && userRole !== 'staff') {
        throw new BadRequestException('Only facility and staff users can upload users');
      }

      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }

      return await this.usersService.bulkUpload(uploadExcelDto, facilityId, employeeId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

