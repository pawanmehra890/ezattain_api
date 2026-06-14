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
  Query,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from "@nestjs/swagger";
import { WorkOrderEmailService } from "./work-order-email-template.service";
import { CreateWorkOrderEmailDto } from "./dto/create-email-template.dto";
import { UpdateWorkOrderEmailDto } from "./dto/update-email-template.dto";

@ApiTags("Work Order Email Templates")
@ApiBearerAuth()
@Controller("work-orders/emails")
export class WorkOrderEmailController {
  constructor(private readonly workOrderEmailService: WorkOrderEmailService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Add a new notification email address for work orders (shelter-scoped)",
  })
  @ApiBody({ type: CreateWorkOrderEmailDto })
  @ApiResponse({ status: 201, description: "Email address created" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createEmailDto: CreateWorkOrderEmailDto,
    @Request() req: any,
    @Query("shelterId") queryShelterID?: string,
  ) {
    const shelterId = queryShelterID || createEmailDto.shelterId || req.user?.shelterId || req.shelterId;
    if (!shelterId) throw new BadRequestException("Shelter ID not found");
    const userId = req.user?.userId || req.user?.id;
    return this.workOrderEmailService.create(createEmailDto, shelterId, userId);
  }

  @Get("category/:categoryId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all email addresses for a specific work order category",
  })
  @ApiParam({
    name: "categoryId",
    description: "Category UUID to filter emails by",
  })
  @ApiResponse({
    status: 200,
    description: "Array of email address records for the category",
  })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCategoryId(
    @Param("categoryId") categoryId: string,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token or query");
    return this.workOrderEmailService.findByCategoryId(shelterId, categoryId);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all work order notification email addresses for the current shelter",
  })
  @ApiResponse({ status: 200, description: "Array of email address records" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(@Request() req: any, @Query("shelterId") shelterId?: string) {
    //if (!shelterId) throw new BadRequestException('Shelter ID not found in token');
    return this.workOrderEmailService.findAll(req.user?.userId, shelterId);
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get a single email address record by ID" })
  @ApiParam({ name: "id", description: "Email record UUID" })
  @ApiResponse({ status: 200, description: "Email address record" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(
    @Param("id") id: string,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token or query");
    return this.workOrderEmailService.findOne(id, shelterId);
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a work order notification email address" })
  @ApiParam({ name: "id", description: "Email record UUID" })
  @ApiBody({ type: UpdateWorkOrderEmailDto })
  @ApiResponse({ status: 200, description: "Email address record updated" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateEmailDto: UpdateWorkOrderEmailDto,
    @Request() req: any,
    @Query("shelterId") queryShelterId?: string,
  ) {
    const shelterId = updateEmailDto?.shelterId || req.user?.shelterId || queryShelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token or query");
    return this.workOrderEmailService.update(id, updateEmailDto, shelterId);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Delete a work order notification email address" })
  @ApiParam({ name: "id", description: "Email record UUID" })
  @ApiResponse({ status: 200, description: "Email address record deleted" })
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
    return this.workOrderEmailService.remove(id, shelterId);
  }
}
