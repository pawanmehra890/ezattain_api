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
  ParseIntPipe,
  Optional,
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
import { DayReportsService } from "./day-reports.service";
import { DayReportsCronService } from "./day-reports-cron.service";
import { CreateDayReportDto } from "./dto/create-day-report.dto";
import { BulkCreateDayReportDto } from "./dto/bulk-create-day-report.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { resolveListScope } from "../../common/utils/company-scope.utils";

@ApiTags("Day Reports")
@ApiBearerAuth()
@Controller("day-reports")
export class DayReportsController {
  constructor(
    private readonly dayReportsService: DayReportsService,
    private readonly dayReportsCronService: DayReportsCronService,
  ) {}

  @Post("sync-now")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Manually trigger day-reports sync from external device API",
  })
  @ApiResponse({ status: 202, description: "Sync started in background" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNow(@Request() req: any) {
    const shelterId: string | undefined =
      req?.user?.shelterId || req?.body?.shelterId || undefined;
    const userId: string | undefined = req?.user?.userId || undefined;
    try {
      await this.dayReportsCronService.triggerSync(shelterId, userId);
      return { message: "Day reports sync completed", status: "success" };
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
  @ApiOperation({ summary: "Bulk-create day report records (device sync use)" })
  @ApiBody({ type: BulkCreateDayReportDto })
  @ApiResponse({ status: 200, description: "Day reports created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkCreate(
    @Body() bulkCreateDto: BulkCreateDayReportDto,
    @Request() req?: any,
  ) {
    return this.dayReportsService.bulkCreate(bulkCreateDto, req?.user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a single day report record" })
  @ApiBody({ type: CreateDayReportDto })
  @ApiResponse({ status: 201, description: "Day report created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createDayReportDto: CreateDayReportDto,
    @Request() req?: any,
  ) {
    return this.dayReportsService.create(createDayReportDto, req?.user);
  }

  @Get("date-range")
  @ApiOperation({
    summary: "Get day reports within a date range (shelter-scoped)",
  })
  @ApiQuery({
    name: "startDate",
    required: true,
    example: "2024-01-01",
    description: "Start date (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "endDate",
    required: true,
    example: "2024-01-31",
    description: "End date (YYYY-MM-DD)",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiResponse({ status: 200, description: "Paginated day reports in range" })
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
    return this.dayReportsService.findByDateRange(
      startDate,
      endDate,
      pageNum,
      limitNum,
      scope,
    );
  }

  @Get("customer/:customerId")
  @ApiOperation({ summary: "Get day reports for a specific customer ID" })
  @ApiParam({
    name: "customerId",
    description: "Numeric customer ID",
    example: "99",
  })
  @ApiResponse({ status: 200, description: "Day reports for customer" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCustomerId(@Param("customerId") customerId: string) {
    return this.dayReportsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get("staff/:staffId")
  @ApiOperation({ summary: "Get day reports for a specific staff member" })
  @ApiParam({ name: "staffId", description: "Numeric staff ID", example: "42" })
  @ApiResponse({ status: 200, description: "Day reports for staff member" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffId(@Param("staffId") staffId: string) {
    return this.dayReportsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get("department/:departmentId")
  @ApiOperation({ summary: "Get day reports for a specific department" })
  @ApiParam({
    name: "departmentId",
    description: "Numeric department ID",
    example: "5",
  })
  @ApiResponse({ status: 200, description: "Day reports for department" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByDepartmentId(@Param("departmentId") departmentId: string) {
    return this.dayReportsService.findByDepartmentId(
      parseInt(departmentId, 10),
    );
  }

  @Get()
  @ApiOperation({
    summary: "List day reports with full filtering (shelter-scoped)",
  })
  @ApiQuery({ name: "page", required: false })
  @ApiQuery({ name: "limit", required: false })
  @ApiQuery({ name: "startDate", required: false })
  @ApiQuery({ name: "endDate", required: false })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "departmentIds", required: false })
  @ApiQuery({ name: "late", required: false })
  @ApiQuery({ name: "lv", required: false })
  @ApiQuery({ name: "absent", required: false })
  @ApiQuery({ name: "overtime", required: false })
  @ApiQuery({ name: "leave", required: false })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin or company)",
  })
  @ApiResponse({ status: 200, description: "Paginated day reports" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
    @Query("search") search?: string,
    @Query("departmentIds") departmentIds?: string,
    @Query("late") late?: string,
    @Query("lv") lv?: string,
    @Query("absent") absent?: string,
    @Query("overtime") overtime?: string,
    @Query("leave") leave?: string,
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
    const deptIds = departmentIds
      ? departmentIds.split(",").map(Number).filter(Boolean)
      : undefined;
    return this.dayReportsService.findAll(
      pageNum,
      limitNum,
      scope,
      startDate,
      endDate,
      search,
      deptIds,
      late !== undefined ? parseInt(late, 10) : undefined,
      lv !== undefined ? parseInt(lv, 10) : undefined,
      absent !== undefined ? parseInt(absent, 10) : undefined,
      overtime !== undefined ? parseInt(overtime, 10) : undefined,
      leave !== undefined ? parseInt(leave, 10) : undefined,
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a single day report by numeric ID" })
  @ApiParam({
    name: "id",
    description: "Day report numeric ID",
    example: "1001",
  })
  @ApiResponse({ status: 200, description: "Day report object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findById(@Param("id") id: string) {
    return this.dayReportsService.findById(parseInt(id, 10));
  }
}
