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
  HttpException,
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
import { LeaveRecordsService } from "./leave-records.service";
import { LeaveRecordsCronService } from "./leave-records-cron.service";
import { CreateLeaveRecordDto } from "./dto/create-leave-record.dto";
import { BulkCreateLeaveRecordDto } from "./dto/bulk-create-leave-record.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { resolveListScope } from "../../common/utils/company-scope.utils";

@ApiTags("Leave Records")
@ApiBearerAuth()
@Controller("leave-records")
export class LeaveRecordsController {
  constructor(
    private readonly leaveRecordsService: LeaveRecordsService,
    private readonly leaveRecordsCronService: LeaveRecordsCronService,
  ) {}

  @Post("sync-now")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Manually trigger leave-records sync from external device API",
  })
  @ApiResponse({ status: 202, description: "Sync started in background" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNow(@Request() req: any) {
    const shelterId: string | undefined =
      req?.user?.shelterId || req?.body?.shelterId || undefined;
    const userId: string | undefined = req?.user?.userId || undefined;
    try {
      await this.leaveRecordsCronService.triggerSync(shelterId, userId);
      return { message: "Leave records sync completed", status: "success" };
    } catch (err: any) {
      if (
        err?.message?.includes("400005") ||
        err?.message?.toLowerCase().includes("rate limit") ||
        err?.message?.toLowerCase().includes("too many requests")
      ) {
        throw new HttpException(
          "Yunatt rate limit hit — please wait 60 seconds before retrying.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (
        err?.message?.includes("already running") ||
        err?.message?.includes("skipping")
      ) {
        throw new HttpException(
          "Sync is already running — please wait for it to complete.",
          HttpStatus.CONFLICT,
        );
      }
      throw new HttpException(
        err?.message || "Sync failed",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post("bulk")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Bulk-create leave records (device sync use)" })
  @ApiBody({ type: BulkCreateLeaveRecordDto })
  @ApiResponse({ status: 200, description: "Leave records created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkCreate(
    @Body() bulkCreateDto: BulkCreateLeaveRecordDto,
    @Request() req?: any,
  ) {
    return this.leaveRecordsService.bulkCreate(bulkCreateDto, req?.user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a single leave record" })
  @ApiBody({ type: CreateLeaveRecordDto })
  @ApiResponse({ status: 201, description: "Leave record created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createLeaveRecordDto: CreateLeaveRecordDto,
    @Request() req?: any,
  ) {
    return this.leaveRecordsService.create(createLeaveRecordDto, req?.user);
  }

  @Get("date-range")
  @ApiOperation({
    summary: "Get leave records within a date range (shelter-scoped)",
  })
  @ApiQuery({ name: "startDate", required: true, example: "2024-01-01" })
  @ApiQuery({ name: "endDate", required: true, example: "2024-01-31" })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiResponse({ status: 200, description: "Paginated leave records in range" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByDateRange(
    @Query("startDate") startDate: string,
    @Query("endDate") endDate: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 15;
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.leaveRecordsService.findByDateRange(
      startDate,
      endDate,
      pageNum,
      limitNum,
      scope,
    );
  }

  @Get("customer/:customerId")
  @ApiOperation({ summary: "Get leave records for a specific customer ID" })
  @ApiParam({
    name: "customerId",
    description: "Numeric customer ID",
    example: "99",
  })
  @ApiResponse({ status: 200, description: "Leave records for customer" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCustomerId(@Param("customerId") customerId: string) {
    return this.leaveRecordsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get("staff/:staffId")
  @ApiOperation({ summary: "Get leave records for a specific staff member" })
  @ApiParam({ name: "staffId", description: "Numeric staff ID", example: "42" })
  @ApiResponse({ status: 200, description: "Leave records for staff member" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffId(@Param("staffId") staffId: string) {
    return this.leaveRecordsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get("passed/:passed")
  @ApiOperation({ summary: "Get leave records filtered by approval status" })
  @ApiParam({
    name: "passed",
    description:
      "Approval status code (0 = pending, 1 = approved, 2 = rejected)",
    example: "1",
  })
  @ApiResponse({
    status: 200,
    description: "Leave records with matching approval status",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByPassedStatus(@Param("passed") passed: string) {
    return this.leaveRecordsService.findByPassedStatus(parseInt(passed, 10));
  }

  @Get()
  @ApiOperation({
    summary: "List all leave records with pagination (shelter-scoped)",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin or company)",
  })
  @ApiResponse({ status: 200, description: "Paginated leave records" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 15;
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.leaveRecordsService.findAll(pageNum, limitNum, scope);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a single leave record by numeric ID" })
  @ApiParam({
    name: "id",
    description: "Numeric leave record ID",
    example: "2001",
  })
  @ApiResponse({ status: 200, description: "Leave record object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findById(@Param("id") id: string) {
    return this.leaveRecordsService.findById(parseInt(id, 10));
  }
}
