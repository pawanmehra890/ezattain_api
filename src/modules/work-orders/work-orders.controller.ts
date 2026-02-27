import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Request,
  Query,
  HttpCode,
  HttpStatus,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { WorkOrdersService } from './work-orders.service';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { SendWorkOrderEmailDto } from './dto/send-work-order-email.dto';

@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) { }

  /**
   * Create a new work order (shelter and staff/employee)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createWorkOrderDto: CreateWorkOrderDto, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Shelter and staff/employee users can create work orders
    if (userRole !== 'shelter' && userRole !== 'staff') {
      throw new ForbiddenException('Only shelter and staff users can create work orders');
    }

    if (!shelterId) {
      throw new BadRequestException('Shelter ID not found in token');
    }

    return this.workOrdersService.create(createWorkOrderDto, shelterId, employeeId);
  }

  /**
   * Get all work orders
   * - Admin: sees all work orders (can filter by shelterId query param)
   * - Shelter: sees only their own work orders (shelterId query param is ignored)
   * - Staff/Employee: sees only their shelter's work orders (shelterId query param is ignored)
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('shelterId') shelterIdParam?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;

    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;

    let employeeId = req.user?.employeeId; // For staff/employee users
    let filterShelterId: string | undefined;

    if (userRole === 'admin') {
      // Admin can filter by shelterId query parameter, or see all if not provided
      filterShelterId = shelterIdParam || undefined;
    } else if (userRole === 'shelter') {
      // Shelter users can see all work orders from their shelter
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      filterShelterId = shelterId;
    } else if (userRole === 'staff') {
      // Staff/employee users can see all work orders from their shelter
      // Changed: Employees now see all shelter work orders, not just the ones they created
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      filterShelterId = shelterId;
      // Don't pass employeeId so they see all shelter work orders
      employeeId = undefined;
    } else {
      throw new ForbiddenException('Unauthorized access');
    }

    return this.workOrdersService.findAll(filterShelterId, pageNum, limitNum, startDate, endDate, employeeId, status, priority, search);
  }

  /**
   * Get all work orders with their complete history
   * - Admin: sees all work orders (can filter by shelterId query param)
   * - Shelter: sees all work orders from their shelter
   * - Staff/Employee: sees only their own created work orders
   */
  @Get('history/all')
  @HttpCode(HttpStatus.OK)
  async findAllWithHistory(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('shelterId') shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;

    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;

    let filterShelterId: string | undefined;

    let employeeId = req.user?.employeeId; // For staff/employee users

    if (userRole === 'admin') {
      // Admin can filter by shelterId query parameter, or see all if not provided
      filterShelterId = shelterIdParam || undefined;
    } else if (userRole === 'shelter') {
      // Shelter users can see all work orders from their shelter
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      filterShelterId = shelterId;
    } else if (userRole === 'staff') {
      // Staff/employee users can see all work orders from their shelter
      // Changed: Employees now see all shelter work orders, not just the ones they created
      if (!shelterId) {
        throw new BadRequestException('Shelter ID not found in token');
      }
      filterShelterId = shelterId;
      // Don't pass employeeId so they see all shelter work orders
      employeeId = undefined;
    } else {
      throw new ForbiddenException('Unauthorized access');
    }

    return this.workOrdersService.findAllWithHistory(filterShelterId, pageNum, limitNum, employeeId);
  }

  /**
   * Get work order history (supports /:id/history and /:id/histories)
   */
  @Get([':id/history', ':id/histories'])
  @HttpCode(HttpStatus.OK)
  async getHistory(@Param('id') id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can see any work order history, shelter and staff can only see their own
    const filterShelterId = userRole === 'admin' ? undefined : shelterId;

    return this.workOrdersService.getHistory(id, filterShelterId, employeeId);
  }

  /**
   * Get a single work order by ID
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findOne(@Param('id') id: string, @Request() req: any) {
    // Exclude reserved routes
    if (id === 'emails' || id === 'send-email' || id === 'history') {
      throw new BadRequestException('Invalid work order ID');
    }

    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can see any work order, shelter and staff can only see their own
    const filterShelterId = userRole === 'admin' ? undefined : shelterId;

    return this.workOrdersService.findOne(id, filterShelterId, employeeId);
  }

  /**
   * Update a work order
   * - Admin can update any work order
   * - Shelter and staff can update only their own shelter's work orders
   */
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateWorkOrderDto: UpdateWorkOrderDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can update any work order, shelter and staff can only update their own
    const filterShelterId = userRole === 'admin' ? undefined : shelterId;

    return this.workOrdersService.update(id, updateWorkOrderDto, filterShelterId, employeeId);
  }

  /**
   * Delete a work order
   * - Admin can delete any work order
   * - Shelter and staff can delete only their own shelter's work orders
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can delete any work order, shelter and staff can only delete their own
    const filterShelterId = userRole === 'admin' ? undefined : shelterId;

    return this.workOrdersService.remove(id, filterShelterId, employeeId);
  }

  /**
   * Send work order details via email
   * - Admin and shelter users can send work order details
   */
  @Post('send-email')
  @HttpCode(HttpStatus.OK)
  async sendWorkOrderEmail(@Body() sendWorkOrderEmailDto: SendWorkOrderEmailDto) {
    return this.workOrdersService.sendWorkOrderEmail(sendWorkOrderEmailDto);
  }
}
