import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { MonthReportsService } from './month-reports.service';
import { MonthReportsCronService } from './month-reports-cron.service';
import { CreateMonthReportDto } from './dto/create-month-report.dto';
import { BulkCreateMonthReportDto } from './dto/bulk-create-month-report.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('month-reports')
export class MonthReportsController {
  constructor(
    private readonly monthReportsService: MonthReportsService,
    private readonly monthReportsCronService: MonthReportsCronService,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createMonthReportDto: CreateMonthReportDto) {
    return this.monthReportsService.create(createMonthReportDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateMonthReportDto) {
    return this.monthReportsService.bulkCreate(bulkCreateDto);
  }

  @Get()
  async findAll() {
    return this.monthReportsService.findAll();
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.monthReportsService.findById(parseInt(id, 10));
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.monthReportsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string) {
    return this.monthReportsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get('month/:month')
  async findByMonth(@Param('month') month: string) {
    return this.monthReportsService.findByMonth(month);
  }

  @Get('department/:departmentName')
  async findByDepartmentName(@Param('departmentName') departmentName: string) {
    return this.monthReportsService.findByDepartmentName(departmentName);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    try {
      await this.monthReportsCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

