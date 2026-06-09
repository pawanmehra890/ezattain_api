import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  HttpException,
  Request,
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
import { MonthReportsService } from "./month-reports.service";
import { MonthReportsCronService } from "./month-reports-cron.service";
import { CreateMonthReportDto } from "./dto/create-month-report.dto";
import { BulkCreateMonthReportDto } from "./dto/bulk-create-month-report.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { resolveListScope } from "../../common/utils/company-scope.utils";

@ApiTags("Month Reports")
@ApiBearerAuth()
@Controller("month-reports")
export class MonthReportsController {
  constructor(
    private readonly monthReportsService: MonthReportsService,
    private readonly monthReportsCronService: MonthReportsCronService,
  ) {}

  @Post("sync-now")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Manually trigger month-reports sync from external device API",
  })
  @ApiResponse({ status: 202, description: "Sync started in background" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNow(@Request() req: any) {
    const shelterId: string | undefined =
      req?.user?.shelterId || req?.body?.shelterId || undefined;
    const userId: string | undefined = req?.user?.userId || undefined;
    try {
      await this.monthReportsCronService.triggerSync(shelterId, userId);
      return { message: "Month reports sync completed", status: "success" };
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
  @ApiOperation({
    summary: "Bulk-create month report records (device sync use)",
  })
  @ApiBody({ type: BulkCreateMonthReportDto })
  @ApiResponse({ status: 200, description: "Month reports created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkCreate(
    @Body() bulkCreateDto: BulkCreateMonthReportDto,
    @Request() req?: any,
  ) {
    return this.monthReportsService.bulkCreate(bulkCreateDto, req?.user);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a single month report record" })
  @ApiBody({ type: CreateMonthReportDto })
  @ApiResponse({ status: 201, description: "Month report created" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createMonthReportDto: CreateMonthReportDto,
    @Request() req?: any,
  ) {
    return this.monthReportsService.create(createMonthReportDto, req?.user);
  }

  @Get("customer/:customerId")
  @ApiOperation({ summary: "Get month reports for a specific customer ID" })
  @ApiParam({ name: "customerId", example: "99" })
  @ApiResponse({ status: 200, description: "Month reports for customer" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCustomerId(@Param("customerId") customerId: string) {
    return this.monthReportsService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get("staff/:staffId")
  @ApiOperation({ summary: "Get month reports for a specific staff member" })
  @ApiParam({ name: "staffId", example: "42" })
  @ApiResponse({ status: 200, description: "Month reports for staff" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffId(@Param("staffId") staffId: string) {
    return this.monthReportsService.findByStaffId(parseInt(staffId, 10));
  }

  @Get("month/:month")
  @ApiOperation({
    summary: "Get month reports for a specific month string (e.g. 2024-01)",
  })
  @ApiParam({
    name: "month",
    description: "Month in YYYY-MM format",
    example: "2024-01",
  })
  @ApiResponse({ status: 200, description: "Month reports for that month" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByMonth(@Param("month") month: string) {
    return this.monthReportsService.findByMonth(month);
  }

  @Get("department/:departmentName")
  @ApiOperation({ summary: "Get month reports for a specific department name" })
  @ApiParam({
    name: "departmentName",
    description: "Department name string",
    example: "Shelter A",
  })
  @ApiResponse({ status: 200, description: "Month reports for department" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByDepartmentName(@Param("departmentName") departmentName: string) {
    return this.monthReportsService.findByDepartmentName(departmentName);
  }

  @Get()
  @ApiOperation({
    summary: "List month reports with full filtering (shelter-scoped)",
  })
  @ApiQuery({ name: "page", required: false })
  @ApiQuery({ name: "limit", required: false })
  @ApiQuery({ name: "month", required: false })
  @ApiQuery({ name: "search", required: false })
  @ApiQuery({ name: "departmentIds", required: false })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin or company)",
  })
  @ApiResponse({ status: 200, description: "Paginated month reports" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("month") month?: string,
    @Query("search") search?: string,
    @Query("departmentIds") departmentIds?: string,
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
    return this.monthReportsService.findAll(
      pageNum,
      limitNum,
      scope,
      month,
      search,
      deptIds,
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a single month report by numeric ID" })
  @ApiParam({
    name: "id",
    description: "Numeric month report ID",
    example: "3001",
  })
  @ApiResponse({ status: 200, description: "Month report object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findById(@Param("id") id: string) {
    return this.monthReportsService.findById(parseInt(id, 10));
  }
}
