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
   * Create a new work order (facility and staff/employee)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() createWorkOrderDto: CreateWorkOrderDto, @Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Facility and staff/employee users can create work orders
    if (userRole !== 'facility' && userRole !== 'staff') {
      throw new ForbiddenException('Only facility and staff users can create work orders');
    }

    if (!facilityId) {
      throw new BadRequestException('Facility ID not found in token');
    }

    return this.workOrdersService.create(createWorkOrderDto, facilityId, employeeId);
  }

  /**
   * Get all work orders
   * - Admin: sees all work orders (can filter by facilityId query param)
   * - Facility: sees only their own work orders (facilityId query param is ignored)
   * - Staff/Employee: sees only their facility's work orders (facilityId query param is ignored)
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('facilityId') facilityIdParam?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;

    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;

    let employeeId = req.user?.employeeId; // For staff/employee users
    let filterFacilityId: string | undefined;

    if (userRole === 'admin') {
      // Admin can filter by facilityId query parameter, or see all if not provided
      filterFacilityId = facilityIdParam || undefined;
    } else if (userRole === 'facility') {
      // Facility users can see all work orders from their facility
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      filterFacilityId = facilityId;
    } else if (userRole === 'staff') {
      // Staff/employee users can see all work orders from their facility
      // Changed: Employees now see all facility work orders, not just the ones they created
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      filterFacilityId = facilityId;
      // Don't pass employeeId so they see all facility work orders
      employeeId = undefined;
    } else {
      throw new ForbiddenException('Unauthorized access');
    }

    return this.workOrdersService.findAll(filterFacilityId, pageNum, limitNum, startDate, endDate, employeeId);
  }

  /**
   * Get all work orders with their complete history
   * - Admin: sees all work orders (can filter by facilityId query param)
   * - Facility: sees all work orders from their facility
   * - Staff/Employee: sees only their own created work orders
   */
  @Get('history/all')
  @HttpCode(HttpStatus.OK)
  async findAllWithHistory(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('facilityId') facilityIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;

    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;

    let filterFacilityId: string | undefined;

    let employeeId = req.user?.employeeId; // For staff/employee users

    if (userRole === 'admin') {
      // Admin can filter by facilityId query parameter, or see all if not provided
      filterFacilityId = facilityIdParam || undefined;
    } else if (userRole === 'facility') {
      // Facility users can see all work orders from their facility
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      filterFacilityId = facilityId;
    } else if (userRole === 'staff') {
      // Staff/employee users can see all work orders from their facility
      // Changed: Employees now see all facility work orders, not just the ones they created
      if (!facilityId) {
        throw new BadRequestException('Facility ID not found in token');
      }
      filterFacilityId = facilityId;
      // Don't pass employeeId so they see all facility work orders
      employeeId = undefined;
    } else {
      throw new ForbiddenException('Unauthorized access');
    }

    return this.workOrdersService.findAllWithHistory(filterFacilityId, pageNum, limitNum, employeeId);
  }

  /**
   * Get work order history (supports /:id/history and /:id/histories)
   */
  @Get([':id/history', ':id/histories'])
  @HttpCode(HttpStatus.OK)
  async getHistory(@Param('id') id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can see any work order history, facility and staff can only see their own
    const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

    return this.workOrdersService.getHistory(id, filterFacilityId, employeeId);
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
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can see any work order, facility and staff can only see their own
    const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

    return this.workOrdersService.findOne(id, filterFacilityId, employeeId);
  }

  /**
   * Update a work order
   * - Admin can update any work order
   * - Facility and staff can update only their own facility's work orders
   */
  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateWorkOrderDto: UpdateWorkOrderDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can update any work order, facility and staff can only update their own
    const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

    return this.workOrdersService.update(id, updateWorkOrderDto, filterFacilityId, employeeId);
  }

  /**
   * Delete a work order
   * - Admin can delete any work order
   * - Facility and staff can delete only their own facility's work orders
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const facilityId = req.user?.facilityId;
    const employeeId = req.user?.employeeId; // For staff/employee users

    // Admin can delete any work order, facility and staff can only delete their own
    const filterFacilityId = userRole === 'admin' ? undefined : facilityId;

    return this.workOrdersService.remove(id, filterFacilityId, employeeId);
  }

  /**
   * Send work order details via email
   * - Admin and facility users can send work order details
   */
  @Post('send-email')
  @HttpCode(HttpStatus.OK)
  async sendWorkOrderEmail(@Body() sendWorkOrderEmailDto: SendWorkOrderEmailDto) {
    return this.workOrdersService.sendWorkOrderEmail(sendWorkOrderEmailDto);
  }
}
