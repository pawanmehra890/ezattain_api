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
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
  ApiQuery,
} from "@nestjs/swagger";
import { WorkOrdersService } from "./work-orders.service";
import { CreateWorkOrderDto } from "./dto/create-work-order.dto";
import { UpdateWorkOrderDto } from "./dto/update-work-order.dto";
import { SendWorkOrderEmailDto } from "./dto/send-work-order-email.dto";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";

@ApiTags("Work Orders")
@ApiBearerAuth()
@Controller("work-orders")
export class WorkOrdersController {
  constructor(private readonly workOrdersService: WorkOrdersService) {}

  @Post("send-email")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Send work order details to one or more email addresses",
  })
  @ApiBody({ type: SendWorkOrderEmailDto })
  @ApiResponse({ status: 200, description: "Email sent successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async sendWorkOrderEmail(
    @Body() sendWorkOrderEmailDto: SendWorkOrderEmailDto,
  ) {
    return this.workOrdersService.sendWorkOrderEmail(sendWorkOrderEmailDto);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Create a new work order. shelterId taken from payload; falls back to token.",
  })
  @ApiBody({ type: CreateWorkOrderDto })
  @ApiResponse({ status: 201, description: "Work order created" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Only shelter and staff users can create work orders",
  })
  async create(
    @Body() createWorkOrderDto: CreateWorkOrderDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const employeeId = req.user?.employeeId;
    const companyId = userRole === "company" ? req.user?.userId : undefined;

    // Prefer shelterId from payload, fall back to token
    const shelterId =
      (createWorkOrderDto as any).shelterId || req.user?.shelterId;

    if (
      userRole !== "shelter" &&
      userRole !== "staff" &&
      userRole !== "team_member" &&
      userRole !== "company"
    ) {
      throw new ForbiddenException(
        "Only shelter and staff users can create work orders",
      );
    }
    if (!shelterId) {
      throw new BadRequestException(
        "Shelter ID is required (provide in payload or use a shelter token)",
      );
    }

    return this.workOrdersService.create(
      createWorkOrderDto,
      shelterId,
      employeeId,
      companyId,
    );
  }

  @Get("history/all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all work orders with their complete status history",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 10 })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiResponse({
    status: 200,
    description: "Paginated work orders with history",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAllWithHistory(
    @Request() req: any,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      req.user?.shelterId,
      shelterIdParam?.trim() || undefined,
    );
    let employeeId = req.user?.employeeId;

    if (userRole === "shelter" || userRole === "staff") {
      if (!scope.shelterId)
        throw new BadRequestException("Shelter ID not found in token");
    } else if (!isAdminRole(userRole) && userRole !== "company") {
      throw new ForbiddenException("Unauthorized access");
    }

    if (userRole === "staff") {
      employeeId = undefined;
    }

    return this.workOrdersService.findAllWithHistory(
      scope,
      pageNum,
      limitNum,
      employeeId,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "List work orders – admin sees all/filter by shelterId; shelter/staff scoped to their shelter",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 10 })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiQuery({
    name: "startDate",
    required: false,
    example: "2024-01-01",
    description: "Start date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "endDate",
    required: false,
    example: "2024-12-31",
    description: "End date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "status",
    required: false,
    enum: ["pending", "in_progress", "completed", "cancelled"],
  })
  @ApiQuery({
    name: "priority",
    required: false,
    enum: ["low", "medium", "high", "urgent"],
  })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by title, name, or description",
  })
  @ApiResponse({ status: 200, description: "Paginated list of work orders" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("status") status?: string,
    @Query("priority") priority?: string,
    @Query("search") search?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
  ) {
    const userRole = req.user?.role;
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      req.user?.shelterId,
      shelterIdParam?.trim() || undefined,
    );
    let employeeId = req.user?.employeeId;

    if (userRole === "shelter" || userRole === "staff") {
      if (!scope.shelterId)
        throw new BadRequestException("Shelter ID not found in token");
    } else if (!isAdminRole(userRole) && userRole !== "company") {
      throw new ForbiddenException("Unauthorized access");
    }

    if (userRole === "staff") {
      employeeId = undefined;
    }

    return this.workOrdersService.findAll(
      scope,
      pageNum,
      limitNum,
      startDate,
      endDate,
      employeeId,
      status,
      priority,
      search,
      sortBy,
      sortDir,
    );
  }

  @Get(":id/history")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get status change history for a single work order",
  })
  @ApiParam({ name: "id", description: "Work order UUID" })
  @ApiResponse({ status: 200, description: "Array of history entries" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getHistory(@Param("id") id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const scope = isAdminRole(userRole)
      ? {}
      : resolveListScope(userRole, req.user?.userId, shelterId);
    return this.workOrdersService.getHistory(id, scope, employeeId);
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get a single work order by ID" })
  @ApiParam({ name: "id", description: "Work order UUID" })
  @ApiResponse({ status: 200, description: "Work order object" })
  @ApiResponse({ status: 400, description: "Invalid ID" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(@Param("id") id: string, @Request() req: any) {
    if (id === "emails" || id === "send-email" || id === "history") {
      throw new BadRequestException("Invalid work order ID");
    }
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const scope = isAdminRole(userRole)
      ? {}
      : resolveListScope(userRole, req.user?.userId, shelterId);
    return this.workOrdersService.findOne(id, scope, employeeId);
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Update a work order (admin can update any; shelter/staff scoped)",
  })
  @ApiParam({ name: "id", description: "Work order UUID" })
  @ApiBody({ type: UpdateWorkOrderDto })
  @ApiResponse({ status: 200, description: "Work order updated" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateWorkOrderDto: UpdateWorkOrderDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const scope = isAdminRole(userRole)
      ? {}
      : resolveListScope(userRole, req.user?.userId, shelterId);
    return this.workOrdersService.update(
      id,
      updateWorkOrderDto,
      scope,
      employeeId,
    );
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Delete a work order (admin can delete any; shelter/staff scoped)",
  })
  @ApiParam({ name: "id", description: "Work order UUID" })
  @ApiResponse({ status: 200, description: "Work order deleted" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async remove(@Param("id") id: string, @Request() req: any) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const scope = isAdminRole(userRole)
      ? {}
      : resolveListScope(userRole, req.user?.userId, shelterId);
    return this.workOrdersService.remove(id, scope, employeeId);
  }
}
