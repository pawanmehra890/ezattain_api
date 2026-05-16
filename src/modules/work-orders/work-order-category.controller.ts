import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody, ApiParam, ApiQuery } from '@nestjs/swagger';
import { WorkOrderCategoryService } from './work-order-category.service';
import { CreateWorkOrderCategoryDto } from './dto/create-work-order-category.dto';
import { UpdateWorkOrderCategoryDto } from './dto/update-work-order-category.dto';

@ApiTags('Work Order Categories')
@ApiBearerAuth()
@Controller('work-orders/categories')
export class WorkOrderCategoryController {
  constructor(private readonly workOrderCategoryService: WorkOrderCategoryService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new work order category for the current shelter' })
  @ApiBody({ type: CreateWorkOrderCategoryDto })
  @ApiResponse({ status: 201, description: 'Category created' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing or validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async create(@Body() createCategoryDto: CreateWorkOrderCategoryDto, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.create(createCategoryDto, shelterId);
  }

  @Get('active')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all active work order categories for the current shelter' })
  @ApiQuery({ name: 'shelterId', required: false, description: 'Shelter ID (admin override)' })
  @ApiResponse({ status: 200, description: 'Array of active categories' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findActive(@Request() req: any, @Query('shelterId') queryShelterId?: string) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.findActiveCategories(shelterId);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get all work order categories for the current shelter (active and inactive)' })
  @ApiQuery({ name: 'shelterId', required: false, description: 'Shelter ID (admin override)' })
  @ApiResponse({ status: 200, description: 'Array of all categories' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findAll(@Request() req: any, @Query('shelterId') queryShelterId?: string) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.findAll(shelterId);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get a single work order category by ID' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiQuery({ name: 'shelterId', required: false, description: 'Shelter ID (admin override)' })
  @ApiResponse({ status: 200, description: 'Category object' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async findOne(@Param('id') id: string, @Request() req: any, @Query('shelterId') queryShelterId?: string) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.findOne(id, shelterId);
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a work order category' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiBody({ type: UpdateWorkOrderCategoryDto })
  @ApiResponse({ status: 200, description: 'Category updated' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing or validation error' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async update(
    @Param('id') id: string,
    @Body() updateCategoryDto: UpdateWorkOrderCategoryDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.update(id, updateCategoryDto, shelterId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a work order category' })
  @ApiParam({ name: 'id', description: 'Category UUID' })
  @ApiResponse({ status: 200, description: 'Category deleted' })
  @ApiResponse({ status: 400, description: 'Shelter ID missing' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async remove(@Param('id') id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderCategoryService.remove(id, shelterId);
  }
}
