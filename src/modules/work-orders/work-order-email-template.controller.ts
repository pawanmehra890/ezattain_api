import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { WorkOrderEmailService } from './work-order-email-template.service';
import { CreateWorkOrderEmailDto } from './dto/create-email-template.dto';
import { UpdateWorkOrderEmailDto } from './dto/update-email-template.dto';

@Controller('work-orders/emails')
export class WorkOrderEmailController {
  constructor(private readonly workOrderEmailService: WorkOrderEmailService) {}

  /**
   * Create a new email address (facility-specific)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createEmailDto: CreateWorkOrderEmailDto, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.create(createEmailDto, facilityId);
  }

  /**
   * Get all email addresses for the current facility
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.findAll(facilityId);
  }

  /**
   * Get all email addresses for the current facility filtered by categoryId
   */
  @Get('category/:categoryId')
  @HttpCode(HttpStatus.OK)
  async findByCategoryId(@Param('categoryId') categoryId: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.findByCategoryId(facilityId, categoryId);
  }

  /**
   * Get a single email address by ID (must belong to the facility)
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.findOne(id, facilityId);
  }

  /**
   * Update an email address (must belong to the facility)
   */
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateEmailDto: UpdateWorkOrderEmailDto,
    @Request() req: any,
  ) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.update(id, updateEmailDto, facilityId);
  }

  /**
   * Delete an email address (must belong to the facility)
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderEmailService.remove(id, facilityId);
  }
}
