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
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly attendanceCronService: AttendanceCronService,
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
  // Get attendance records - automatically filtered by facility and optionally by machineType
  // Flow: Facility creates Machine (device) -> Machine has series + facilityId + machineType
  //       -> Attendance comes with series -> system checks if series belongs to facility's devices
  //       -> When facility queries, only sees attendance from their machines (by series match)
  //       -> If machineType provided, only shows attendance from machines of that type
  // Supports all filters: enrollId, clientName, machineType, checkIn, series, startdate, enddate, machineFor, bedNumber, facilityId
  // When no facilityId is provided (admin), shows all facilities' attendance data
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
    @Query('facilityId') facilityIdParam?: string, // For admin to filter by facility (if not provided, shows all facilities)
    @Query('atten') atten?: string, // Filter: exclude meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('meals') meals?: string, // Filter: only show meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('remark') remark?: string, // Filter by specific remark: Breakfast, Lunch, or Dinner
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    // Get facilityId from token - only attendance from this facility's machines will be shown
    // For admin (no token facilityId), use query param if provided
    // If no facilityId is provided (neither from token nor query param), show all facilities' data
    const tokenFacilityId = req?.user?.facilityId;
    const userRole = req?.user?.role;
    const employeeId = req?.user?.employeeId;

    // For facility users and staff/employee users, always use token facilityId
    // For admin users, use query param if provided, otherwise undefined (shows all facilities)
    let facilityId: string | undefined;
    if (userRole === 'admin') {
      // Admin user - use query param if provided, otherwise undefined (shows all facilities)
      facilityId = facilityIdParam || undefined;
    } else if (tokenFacilityId) {
      // Facility user or Staff/Employee user - always filter by their facility (from token)
      // Employee token already contains facilityId of the facility they belong to
      facilityId = tokenFacilityId;
    } else {
      // Other users - use query param if provided
      facilityId = facilityIdParam;
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      facilityId,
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
    });
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string, @Request() req?: any) {
    const facilityId = req?.user?.facilityId;
    return this.attendanceService.findByStaffId(parseInt(staffId, 10), facilityId);
  }

  @Get('staff-number/:staffNumber')
  async findByStaffNumber(@Param('staffNumber') staffNumber: string, @Request() req?: any) {
    const facilityId = req?.user?.facilityId;
    return this.attendanceService.findByStaffNumber(staffNumber, facilityId);
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string, @Request() req?: any) {
    const facilityId = req?.user?.facilityId;
    return this.attendanceService.findByCustomerId(parseInt(customerId, 10), facilityId);
  }

  @Get('date-range')
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Request() req?: any,
  ) {
    const facilityId = req?.user?.facilityId;
    return this.attendanceService.findByDateRange(startDate, endDate, facilityId);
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

  @Post('backfill-facility-ids')
  @HttpCode(HttpStatus.OK)
  async backfillFacilityIds() {
    return this.attendanceService.backfillFacilityIds();
  }

  @Get('debug/check-series/:series')
  @HttpCode(HttpStatus.OK)
  async checkSeries(@Param('series') series: string, @Request() req?: any) {
    const facilityId = req?.user?.facilityId;
    return this.attendanceService.checkDeviceSeriesMapping(series, facilityId);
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
    @Query('facilityId') facilityIdParam?: string,
    @Query('atten') atten?: string, // Filter: exclude meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('meals') meals?: string, // Filter: only show meal-related remarks (Breakfast, Lunch, Dinner)
    @Query('remark') remark?: string, // Filter by specific remark: Breakfast, Lunch, or Dinner
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;

    // Get facilityId: for admin, use query param if provided; for facility users, always use token facilityId
    const userRole = req?.user?.role;
    const tokenFacilityId = req?.user?.facilityId;
    let facilityId: string | undefined;

    if (userRole === 'admin') {
      // Admin can use query param to filter by specific facility, or see all if not provided
      facilityId = facilityIdParam;
    } else if (tokenFacilityId) {
      // Facility users: always use their token facilityId (ignore query param for security)
      facilityId = tokenFacilityId;
    } else {
      // Fallback: use query param if provided
      facilityId = facilityIdParam;
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      facilityId,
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
    const facilityId = req?.user?.facilityId;

    return this.attendanceService.getAttendanceReport({
      page: pageNum,
      limit: limitNum,
      facilityId,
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

