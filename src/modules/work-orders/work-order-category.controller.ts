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
import { WorkOrderCategoryService } from './work-order-category.service';
import { CreateWorkOrderCategoryDto } from './dto/create-work-order-category.dto';
import { UpdateWorkOrderCategoryDto } from './dto/update-work-order-category.dto';

@Controller('work-orders/categories')
export class WorkOrderCategoryController {
  constructor(private readonly workOrderCategoryService: WorkOrderCategoryService) {}

  /**
   * Create a new work order category (facility-specific)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createCategoryDto: CreateWorkOrderCategoryDto, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.create(createCategoryDto, facilityId);
  }

  /**
   * Get all categories for the current facility
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.findAll(facilityId);
  }

  /**
   * Get all active categories for the current facility
   */
  @Get('active')
  @HttpCode(HttpStatus.OK)
  async findActive(@Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.findActiveCategories(facilityId);
  }

  /**
   * Get a single category by ID (must belong to the facility)
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.findOne(id, facilityId);
  }

  /**
   * Update a category (must belong to the facility)
   */
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateWorkOrderCategoryDto,
    @Request() req: any,
  ) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.update(id, updateCategoryDto, facilityId);
  }

  /**
   * Delete a category (must belong to the facility)
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const facilityId = req.user?.facilityId;

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrderCategoryService.remove(id, facilityId);
  }
}
