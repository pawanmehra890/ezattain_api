import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { DayReportsService } from './day-reports.service';
import { DayReportsCronService } from './day-reports-cron.service';
import { CreateDayReportDto } from './dto/create-day-report.dto';
import { BulkCreateDayReportDto } from './dto/bulk-create-day-report.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('day-reports')
export class DayReportsController {
  constructor(
    private readonly dayReportsService: DayReportsService,
    private readonly dayReportsCronService: DayReportsCronService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createDayReportDto: CreateDayReportDto) {
    return this.dayReportsService.create(createDayReportDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateDayReportDto) {
    return this.dayReportsService.bulkCreate(bulkCreateDto);
  }

  @Get()
  async findAll() {
    return this.dayReportsService.findAll();
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.dayReportsService.findById(parseInt(id, 10));
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.dayReportsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string) {
    return this.dayReportsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get('department/:departmentId')
  async findByDepartmentId(@Param('departmentId') departmentId: string) {
    return this.dayReportsService.findByDepartmentId(parseInt(departmentId, 10));
  }

  @Get('date-range')
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
  ) {
    return this.dayReportsService.findByDateRange(startDate, endDate);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    try {
      await this.dayReportsCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

