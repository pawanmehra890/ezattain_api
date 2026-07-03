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
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { WorkOrderCategoryService } from "./work-order-category.service";
import { CreateWorkOrderCategoryDto } from "./dto/create-work-order-category.dto";
import { UpdateWorkOrderCategoryDto } from "./dto/update-work-order-category.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import {
  resolveCompanyIdForInsert,
  resolveListScope,
} from "../../common/utils/company-scope.utils";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Work Order Categories")
@ApiBearerAuth()
@Controller("work-orders/categories")
export class WorkOrderCategoryController {
  constructor(
    private readonly workOrderCategoryService: WorkOrderCategoryService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Create a new work order category. shelterId taken from payload; falls back to token.",
  })
  @ApiBody({ type: CreateWorkOrderCategoryDto })
  @ApiResponse({ status: 201, description: "Category created" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createCategoryDto: CreateWorkOrderCategoryDto,
    @Request() req: any,
  ) {
    // Prefer shelterId from payload, fall back to token
    const shelterId =
      (createCategoryDto as any).shelterId || req.user?.shelterId;
    if (!shelterId)
      throw new BadRequestException(
        "Shelter ID is required (provide in payload or use a shelter token)",
      );
    const companyId = await resolveCompanyIdForInsert(
      this.shelterRepo,
      req.user,
      shelterId,
    );
    return this.workOrderCategoryService.create(
      createCategoryDto,
      shelterId,
      companyId,
    );
  }

  @Get("active")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all active work order categories. Optionally filter by shelterId.",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Shelter ID (optional)",
  })
  @ApiResponse({ status: 200, description: "Array of active categories" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findActive(
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const userRole = req.user?.role;
    const scope = isAdminRole(userRole)
      ? queryShelterId
        ? { shelterId: queryShelterId }
        : {}
      : resolveListScope(
          userRole,
          req.user?.userId,
          req.user?.shelterId,
          queryShelterId,
        );
    return this.workOrderCategoryService.findActiveCategories(scope);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all work order categories. Optionally filter by shelterId or customerId.",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Shelter ID (optional)",
  })
  @ApiQuery({
    name: "customerId",
    required: false,
    description: "Numeric customer ID — resolves to the matching shelter",
  })
  @ApiResponse({ status: 200, description: "Array of all categories" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
    @Query("customerId") queryCustomerId?: string,
  ) {
    let shelterId = req.user?.shelterId || queryShelterId || undefined;
    const userRole = req.user?.role;

    // Resolve shelterId from customerId when provided
    if (!shelterId && queryCustomerId) {
      const cid = parseInt(queryCustomerId, 10);
      if (!isNaN(cid)) {
        const shelter = await this.shelterRepo.findOne({
          where: { customerId: String(cid) },
          select: ["id"],
        });
        shelterId = shelter?.id;
      }
    }

    const scope = isAdminRole(userRole)
      ? shelterId
        ? { shelterId }
        : {}
      : resolveListScope(
          userRole,
          req.user?.userId,
          req.user?.shelterId,
          shelterId,
        );

    return this.workOrderCategoryService.findAll(scope);
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get a single work order category by ID" })
  @ApiParam({ name: "id", description: "Category UUID" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Shelter ID (admin override)",
  })
  @ApiResponse({ status: 200, description: "Category object" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(
    @Param("id") id: string,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token");
    return this.workOrderCategoryService.findOne(id, shelterId);
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a work order category" })
  @ApiParam({ name: "id", description: "Category UUID" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Shelter ID (required if not in token)",
  })
  @ApiBody({ type: UpdateWorkOrderCategoryDto })
  @ApiResponse({ status: 200, description: "Category updated" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateCategoryDto: UpdateWorkOrderCategoryDto,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token or query");
    return this.workOrderCategoryService.update(
      id,
      updateCategoryDto,
      shelterId,
    );
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Delete a work order category" })
  @ApiParam({ name: "id", description: "Category UUID" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Shelter ID (required if not in token)",
  })
  @ApiResponse({ status: 200, description: "Category deleted" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async remove(
    @Param("id") id: string,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token or query");
    return this.workOrderCategoryService.remove(id, shelterId);
  }
}
