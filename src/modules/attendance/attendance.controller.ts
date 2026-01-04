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
  // Get attendance records - automatically filtered by shelter
  // Flow: Shelter creates Machine (device) -> Machine has series + shelterId
  //       -> Attendance comes with series -> system checks if series belongs to shelter's devices
  //       -> When shelter queries, only sees attendance from their machines (by series match)
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('startdate') startDate?: string,
    @Query('enddate') endDate?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    // Get shelterId from token - only attendance from this shelter's machines will be shown
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.findAll(pageNum, limitNum, shelterId, startDate, endDate);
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
}

