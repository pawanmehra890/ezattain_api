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
   * Create a new work order category (shelter-specific)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createCategoryDto: CreateWorkOrderCategoryDto, @Request() req: any) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.create(createCategoryDto, shelterId);
  }

  /**
   * Get all categories for the current shelter
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Request() req: any) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.findAll(shelterId);
  }

  /**
   * Get all active categories for the current shelter
   */
  @Get('active')
  @HttpCode(HttpStatus.OK)
  async findActive(@Request() req: any) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.findActiveCategories(shelterId);
  }

  /**
   * Get a single category by ID (must belong to the shelter)
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.findOne(id, shelterId);
  }

  /**
   * Update a category (must belong to the shelter)
   */
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateWorkOrderCategoryDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.update(id, updateCategoryDto, shelterId);
  }

  /**
   * Delete a category (must belong to the shelter)
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrderCategoryService.remove(id, shelterId);
  }
}
