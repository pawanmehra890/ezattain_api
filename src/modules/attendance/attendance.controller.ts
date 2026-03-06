import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  Body,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { AttendanceCronService } from './attendance-cron.service';
import { RoomsService } from '../rooms/rooms.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly attendanceCronService: AttendanceCronService,
    private readonly roomService: RoomsService,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createAttendanceDto: CreateAttendanceDto) {
    return this.attendanceService.create(createAttendanceDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateAttendanceDto) {
    return this.attendanceService.bulkCreate(bulkCreateDto);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  async sync(@Body() data: { result: number; errCode: number; msg: string; data: { total: number; rows: CreateAttendanceDto[] } }) {
    // Handle the exact format from the API response
    if (data.data && data.data.rows) {
      const bulkCreateDto: BulkCreateAttendanceDto = {
        rows: data.data.rows,
      };
      return this.attendanceService.bulkCreate(bulkCreateDto);
    }
    return { message: 'Invalid data format' };
  }

  @Get()
  // Get attendance records - automatically filtered by shelter and optionally by machineType
  // Flow: Shelter creates Machine (device) -> Machine has series + shelterId + machineType
  //       -> Attendance comes with series -> system checks if series belongs to shelter's devices
  //       -> When shelter queries, only sees attendance from their machines (by series match)
  //       -> If machineType provided, only shows attendance from machines of that type
  // Supports all filters: enrollId, clientName, machineType, checkIn, series, startdate, enddate, machineFor, bedNumber, shelterId
  // When no shelterId is provided (admin), shows all shelters' attendance data
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('startdate') startDate?: string,
    @Query('enddate') endDate?: string,
    @Query('machinetype') machineType?: string,
    @Query('machinefor') machineFor?: string,
    @Query('enrollId') enrollId?: string,
    @Query('clientName') clientName?: string,
    @Query('checkIn') checkIn?: string, // "true" for arrival (inout=0), "false" for departure (inout=1)
    @Query('series') series?: string,
    @Query('bedNumber') bedNumber?: string,
    @Query('roomNumber') roomNumber?: string,
    @Query('shelterId') shelterIdParam?: string, // For admin to filter by shelter (if not provided, shows all shelters)
    @Query('atten') atten?: string, // Filter: exclude meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('meals') meals?: string, // Filter: only show meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('remark') remark?: string, // Filter by specific remark: Breakfast, Lunch, or Dinner
    @Query('source') source?: string, // Filter by source: 'manual' or 'automatic'
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    // Get shelterId from token - only attendance from this shelter's machines will be shown
    // For admin (no token shelterId), use query param if provided
    // If no shelterId is provided (neither from token nor query param), show all shelters' data
    const tokenShelterId = req?.user?.shelterId;
    const userRole = req?.user?.role;
    const employeeId = req?.user?.employeeId;

    // For shelter users and staff/employee users, always use token shelterId
    // For admin users, use query param if provided, otherwise undefined (shows all shelters)
    let shelterId: string | undefined;
    console.log("userRole", userRole);
    console.log("tokenShelterId", tokenShelterId);
    console.log("shelterIdParam", shelterIdParam);
    if (userRole === 'admin') {
      // Admin user - use query param if provided, otherwise undefined (shows all shelters)
      shelterId = shelterIdParam || undefined;
    } else if (tokenShelterId) {
      // Shelter user or Staff/Employee user - always filter by their shelter (from token)
      // Employee token already contains shelterId of the shelter they belong to
      shelterId = tokenShelterId;
    } else {
      // Other users - use query param if provided
      shelterId = shelterIdParam;
    }
    console.log("shelterId", shelterId);

    // Resolve roomNumber to roomId (same as /manual endpoint)
    let roomId: string | undefined;
    if (roomNumber) {
      const room = await this.roomService.findByRoomNumber(roomNumber, shelterId);
      if (room) {
        roomId = room._id.toString();
      }
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      shelterId,
      startDate,
      endDate,
      machineType,
      machineFor,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName,
      checkIn: checkIn === 'true' ? 0 : checkIn === 'false' ? 1 : undefined, // 0 = arrival, 1 = departure
      series,
      bedNumber,
      atten: atten !== undefined, // Exclude meal-related remarks
      meals: meals !== undefined, // Only show meal-related remarks
      remark,
      roomId,
      source, // Filter by source: 'manual' or 'automatic'
    });
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string, @Request() req?: any) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.findByStaffId(parseInt(staffId, 10), shelterId);
  }

  @Get('staff-number/:staffNumber')
  async findByStaffNumber(@Param('staffNumber') staffNumber: string, @Request() req?: any) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.findByStaffNumber(staffNumber, shelterId);
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string, @Request() req?: any) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.findByCustomerId(parseInt(customerId, 10), shelterId);
  }

  @Get('date-range')
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Request() req?: any,
  ) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.findByDateRange(startDate, endDate, shelterId);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    try {
      await this.attendanceCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('backfill-shelter-ids')
  @HttpCode(HttpStatus.OK)
  async backfillShelterIds() {
    return this.attendanceService.backfillShelterIds();
  }

  @Get('debug/check-series/:series')
  @HttpCode(HttpStatus.OK)
  async checkSeries(@Param('series') series: string, @Request() req?: any) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.checkDeviceSeriesMapping(series, shelterId);
  }

  @Get('manual')
  @HttpCode(HttpStatus.OK)
  // Get only manual attendance records (from check-in/check-out API)
  async getManualAttendance(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('startdate') startDate?: string,
    @Query('enddate') endDate?: string,
    @Query('enrollId') enrollId?: string,
    @Query('clientName') clientName?: string,
    @Query('bedNumber') bedNumber?: string,
    @Query('machinetype') machineType?: string,
    @Query('machinefor') machineFor?: string,
    @Query('checkIn') checkIn?: string, // "true" for arrival (inout=0), "false" for departure (inout=1)
    @Query('shelterId') shelterIdParam?: string,
    @Query('atten') atten?: string, // Filter: exclude meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('meals') meals?: string, // Filter: only show meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('remark') remark?: string, // Filter by specific remark: Breakfast, Lunch, or Dinner
    @Query('roomNumber') roomNumber?: string, // Filter by room number
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;

    // Get shelterId: for admin, use query param if provided; for shelter users, always use token shelterId
    const userRole = req?.user?.role;
    const tokenShelterId = req?.user?.shelterId;
    let shelterId: string | undefined;

    if (userRole === 'admin') {
      // Admin can use query param to filter by specific shelter, or see all if not provided
      shelterId = shelterIdParam;
    } else if (tokenShelterId) {
      // Shelter users: always use their token shelterId (ignore query param for security)
      shelterId = tokenShelterId;
    } else {
      // Fallback: use query param if provided
      shelterId = shelterIdParam;
    }

    // Get Room ID if roomNumber is provided
    let roomId: string | undefined;
    if (roomNumber) {
      const room = await this.roomService.findByRoomNumber(roomNumber, shelterId);
      if (room) {
        roomId = room._id.toString();
      }
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      shelterId,
      startDate,
      endDate,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName,
      bedNumber,
      machineType,
      machineFor,
      checkIn: checkIn === 'true' ? 0 : checkIn === 'false' ? 1 : undefined, // 0 = arrival, 1 = departure
      source: 'manual', // Filter only manual records
      atten: atten !== undefined,
      meals: meals !== undefined,
      remark,
      roomId
    });
  }

  @Get('report')
  @HttpCode(HttpStatus.OK)
  // Attendance report with multiple filters
  // Filters: enrollId, clientName (staffName), machineType, checkIn/checkOut (inout), series, date
  async getAttendanceReport(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('enrollId') enrollId?: string,
    @Query('clientName') clientName?: string,
    @Query('machineType') machineType?: string,
    @Query('checkIn') checkIn?: string, // "true" for arrival (inout=0), "false" for departure (inout=1)
    @Query('series') series?: string,
    @Query('startdate') startDate?: string,
    @Query('enddate') endDate?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;
    const shelterId = req?.user?.shelterId;

    return this.attendanceService.getAttendanceReport({
      page: pageNum,
      limit: limitNum,
      shelterId,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName: clientName,
      machineType: machineType,
      checkIn: checkIn === 'true' ? 0 : checkIn === 'false' ? 1 : undefined, // 0 = arrival, 1 = departure
      series: series,
      startDate: startDate,
      endDate: endDate,
    });
  }
}

