import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Body,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { AttendanceCronService } from './attendance-cron.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';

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
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.attendanceService.findAll(pageNum, limitNum);
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string) {
    return this.attendanceService.findByStaffId(parseInt(staffId, 10));
  }

  @Get('staff-number/:staffNumber')
  async findByStaffNumber(@Param('staffNumber') staffNumber: string) {
    return this.attendanceService.findByStaffNumber(staffNumber);
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.attendanceService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('date-range')
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.attendanceService.findByDateRange(startDate, endDate);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    await this.attendanceCronService.triggerSync();
    return { message: 'Sync triggered successfully' };
  }
}

