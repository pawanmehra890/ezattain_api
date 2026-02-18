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
} from '@nestjs/common';
import { LeaveRecordsService } from './leave-records.service';
import { LeaveRecordsCronService } from './leave-records-cron.service';
import { CreateLeaveRecordDto } from './dto/create-leave-record.dto';
import { BulkCreateLeaveRecordDto } from './dto/bulk-create-leave-record.dto';
import { ApiErrorHandler } from '../../common/utils/api-error-handler';

@Controller('leave-records')
export class LeaveRecordsController {
  constructor(
    private readonly leaveRecordsService: LeaveRecordsService,
    private readonly leaveRecordsCronService: LeaveRecordsCronService,
  ) { }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createLeaveRecordDto: CreateLeaveRecordDto) {
    return this.leaveRecordsService.create(createLeaveRecordDto);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  async bulkCreate(@Body() bulkCreateDto: BulkCreateLeaveRecordDto) {
    return this.leaveRecordsService.bulkCreate(bulkCreateDto);
  }

  @Get()
  async findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 15;
    const facilityId = req?.user?.facilityId;
    return this.leaveRecordsService.findAll(pageNum, limitNum, facilityId);
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.leaveRecordsService.findById(parseInt(id, 10));
  }

  @Get('customer/:customerId')
  async findByCustomerId(@Param('customerId') customerId: string) {
    return this.leaveRecordsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get('staff/:staffId')
  async findByStaffId(@Param('staffId') staffId: string) {
    return this.leaveRecordsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get('passed/:passed')
  async findByPassedStatus(@Param('passed') passed: string) {
    return this.leaveRecordsService.findByPassedStatus(parseInt(passed, 10));
  }

  @Get('date-range')
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 15;
    const facilityId = req?.user?.facilityId;
    return this.leaveRecordsService.findByDateRange(startDate, endDate, pageNum, limitNum, facilityId);
  }

  @Post('sync-now')
  @HttpCode(HttpStatus.OK)
  async syncNow() {
    try {
      await this.leaveRecordsCronService.triggerSync();
      return { message: 'Sync triggered successfully' };
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}

