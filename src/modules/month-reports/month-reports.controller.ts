import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam } from '@nestjs/swagger';
import { MonthReportsService } from './month-reports.service';
import { MonthReportsCronService } from './month-reports-cron.service';
import { CreateMonthReportDto } from './dto/create-month-report.dto';
import { BulkCreateMonthReportDto } from './dto/bulk-create-month-report.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@ApiTags('Month Reports')
@ApiBearerAuth()
@Controller('month-reports')
export class MonthReportsController {
  constructor(
    private readonly monthReportsService: MonthReportsService,
    private readonly monthReportsCronService: MonthReportsCronService,
  ) { }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually trigger month-reports sync from external device API' })
  @ApiResponse({ status: 200, description: 'Sync triggered successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async syncNow() {
    try {
      await this.monthReportsCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk-create month report records (device sync use)' })
  @ApiBody({ type: BulkCreateMonthReportDto })
  @ApiResponse({ status: 200, description: 'Month reports created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async bulkCreate(@Body() bulkCreateDto: BulkCreateMonthReportDto) {
    return this.monthReportsService.bulkCreate(bulkCreateDto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a single month report record' })
  @ApiBody({ type: CreateMonthReportDto })
  @ApiResponse({ status: 201, description: 'Month report created' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async create(@Body() createMonthReportDto: CreateMonthReportDto) {
    return this.monthReportsService.create(createMonthReportDto);
  }

  @Get('customer/:customerId')
  @ApiOperation({ summary: 'Get month reports for a specific customer ID' })
  @ApiParam({ name: 'customerId', example: '99' })
  @ApiResponse({ status: 200, description: 'Month reports for customer' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.monthReportsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('staff/:staffId')
  @ApiOperation({ summary: 'Get month reports for a specific staff member' })
  @ApiParam({ name: 'staffId', example: '42' })
  @ApiResponse({ status: 200, description: 'Month reports for staff' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findByStaffId(@Param('staffId') staffId: string) {
    return this.monthReportsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get('month/:month')
  @ApiOperation({ summary: 'Get month reports for a specific month string (e.g. 2024-01)' })
  @ApiParam({ name: 'month', description: 'Month in YYYY-MM format', example: '2024-01' })
  @ApiResponse({ status: 200, description: 'Month reports for that month' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findByMonth(@Param('month') month: string) {
    return this.monthReportsService.findByMonth(month);
  }

  @Get('department/:departmentName')
  @ApiOperation({ summary: 'Get month reports for a specific department name' })
  @ApiParam({ name: 'departmentName', description: 'Department name string', example: 'Shelter A' })
  @ApiResponse({ status: 200, description: 'Month reports for department' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findByDepartmentName(@Param('departmentName') departmentName: string) {
    return this.monthReportsService.findByDepartmentName(departmentName);
  }

  @Get()
  @ApiOperation({ summary: 'List all month reports' })
  @ApiResponse({ status: 200, description: 'Array of month reports' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findAll() {
    return this.monthReportsService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single month report by numeric ID' })
  @ApiParam({ name: 'id', description: 'Numeric month report ID', example: '3001' })
  @ApiResponse({ status: 200, description: 'Month report object' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findById(@Param('id') id: string) {
    return this.monthReportsService.findById(parseInt(id, 10));
  }
}
