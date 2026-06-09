import {
  Controller,
  Post,
  Get,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  Body,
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
import { AttendanceService } from "./attendance.service";
import { AttendanceCronService } from "./attendance-cron.service";
import { RoomsService } from "../rooms/rooms.service";
import { CreateAttendanceDto } from "./dto/create-attendance.dto";
import { BulkCreateAttendanceDto } from "./dto/bulk-create-attendance.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";

@ApiTags("Attendance")
@ApiBearerAuth()
@Controller("attendance")
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly attendanceCronService: AttendanceCronService,
    private readonly roomService: RoomsService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a single attendance record (device sync use)",
  })
  @ApiBody({ type: CreateAttendanceDto })
  @ApiResponse({ status: 201, description: "Attendance record created" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createAttendanceDto: CreateAttendanceDto,
    @Request() req?: any,
  ) {
    return this.attendanceService.create(createAttendanceDto, req?.user);
  }

  @Post("bulk")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Bulk-create attendance records (device sync use)" })
  @ApiBody({ type: BulkCreateAttendanceDto })
  @ApiResponse({ status: 200, description: "Attendance records created" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkCreate(
    @Body() bulkCreateDto: BulkCreateAttendanceDto,
    @Request() req?: any,
  ) {
    return this.attendanceService.bulkCreate(
      bulkCreateDto,
      undefined,
      req?.user,
    );
  }

  @Post("sync")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Receive attendance payload in the native device API format and persist rows",
  })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        result: { type: "number", example: 1 },
        errCode: { type: "number", example: 0 },
        msg: { type: "string", example: "success" },
        data: {
          type: "object",
          properties: {
            total: { type: "number", example: 5 },
            rows: {
              type: "array",
              items: { $ref: "#/components/schemas/CreateAttendanceDto" },
            },
          },
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: "Rows synced or invalid format message",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async sync(
    @Body()
    data: {
      result: number;
      errCode: number;
      msg: string;
      data: { total: number; rows: CreateAttendanceDto[] };
    },
    @Request() req?: any,
  ) {
    if (data.data && data.data.rows) {
      const bulkCreateDto: BulkCreateAttendanceDto = { rows: data.data.rows };
      return this.attendanceService.bulkCreate(
        bulkCreateDto,
        undefined,
        req?.user,
      );
    }
    return { message: "Invalid data format" };
  }

  @Post("sync-now")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "Manually trigger attendance sync from external device API",
  })
  @ApiResponse({ status: 202, description: "Sync started in background" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNow(@Request() req: any) {
    const shelterId: string | undefined = req?.body?.shelterId || undefined;

    console.log("shelterId>>>>>>>>>>", shelterId);
    const userId: string | undefined = req?.user?.userId || undefined;
    const startdate: string | undefined = req?.body?.startdate || undefined;
    const enddate: string | undefined = req?.body?.enddate || undefined;
    try {
      await this.attendanceCronService.triggerSync(
        shelterId,
        startdate,
        enddate,
        userId,
      );
      return { message: "Attendance sync completed", status: "success" };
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

  @Post("backfill-shelter-ids")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Backfill shelterId on existing attendance records that are missing it (admin maintenance)",
  })
  @ApiResponse({
    status: 200,
    description: "Backfill result with updated count",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async backfillShelterIds() {
    return this.attendanceService.backfillShelterIds();
  }

  @Get()
  @ApiOperation({
    summary:
      "List attendance records with rich filtering – shelter/staff scoped; admin sees all or filters by shelterId",
  })
  @ApiQuery({
    name: "page",
    required: false,
    example: 1,
    description: "Page number (default: 1)",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 10,
    description: "Results per page (default: 10)",
  })
  @ApiQuery({
    name: "startdate",
    required: false,
    example: "2024-01-01",
    description: "Start date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "enddate",
    required: false,
    example: "2024-12-31",
    description: "End date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "machinetype",
    required: false,
    description: "Filter by machine/device type",
  })
  @ApiQuery({
    name: "machinefor",
    required: false,
    description: "Filter by machine purpose",
  })
  @ApiQuery({
    name: "enrollId",
    required: false,
    example: "1001",
    description: "Filter by client enroll ID",
  })
  @ApiQuery({
    name: "clientName",
    required: false,
    description: "Search by client name",
  })
  @ApiQuery({
    name: "checkIn",
    required: false,
    enum: ["true", "false"],
    description: "true = arrival (inout=0); false = departure (inout=1)",
  })
  @ApiQuery({
    name: "series",
    required: false,
    description: "Filter by device series number",
  })
  @ApiQuery({
    name: "bedNumber",
    required: false,
    description: "Filter by bed number",
  })
  @ApiQuery({
    name: "roomNumber",
    required: false,
    example: "101",
    description: "Filter by room number (resolved to roomId internally)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiQuery({
    name: "atten",
    required: false,
    description:
      "Exclude meal-related records (Breakfast, Lunch, Dinner) when present",
  })
  @ApiQuery({
    name: "meals",
    required: false,
    description: "Show only meal-related records when present",
  })
  @ApiQuery({
    name: "remark",
    required: false,
    example: "Breakfast",
    description: "Filter by specific remark value",
  })
  @ApiQuery({
    name: "source",
    required: false,
    enum: ["manual", "automatic"],
    description: "Filter by record source",
  })
  @ApiQuery({
    name: "event",
    required: false,
    example: "4,5",
    description:
      'Comma-separated event values to filter by (e.g. "4,5" for curfew violations)',
  })
  @ApiQuery({
    name: "cardId",
    required: false,
    description: "Filter by client card ID (CARES ID)",
  })
  @ApiQuery({
    name: "caresId",
    required: false,
    description: "Filter by client CARES ID (card ID)",
  })
  @ApiResponse({ status: 200, description: "Paginated attendance records" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("startdate") startDate?: string,
    @Query("enddate") endDate?: string,
    @Query("machinetype") machineType?: string,
    @Query("machinefor") machineFor?: string,
    @Query("enrollId") enrollId?: string,
    @Query("clientName") clientName?: string,
    @Query("checkIn") checkIn?: string,
    @Query("series") series?: string,
    @Query("bedNumber") bedNumber?: string,
    @Query("roomNumber") roomNumber?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Query("atten") atten?: string,
    @Query("meals") meals?: string,
    @Query("remark") remark?: string,
    @Query("source") source?: string,
    @Query("event") event?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("cardId") cardId?: string,
    @Query("caresId") caresId?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 10;
    const tokenShelterId = req?.user?.shelterId;
    const userRole = req?.user?.role;
    const requestedShelterId = shelterIdParam?.trim() || undefined;
    const scope = resolveListScope(
      userRole,
      req?.user?.userId,
      tokenShelterId,
      requestedShelterId,
    );

    // Staff can switch facilities via the header dropdown; honor the selected facility
    // only when it is one of the facilities mapped to them in employee_facilities.
    if (userRole === "staff") {
      scope.shelterId = await this.attendanceService.resolveStaffShelterScope(
        req?.user?.userId,
        tokenShelterId,
        requestedShelterId,
      );
    }

    let roomId: string | undefined;
    if (roomNumber) {
      const room = await this.roomService.findByRoomNumber(
        roomNumber,
        scope.shelterId,
      );
      if (room) {
        roomId = room.id.toString();
      }
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      shelterId: scope.shelterId,
      companyId: scope.companyId,
      startDate,
      endDate,
      machineType,
      machineFor,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName,
      checkIn: checkIn === "true" ? 0 : checkIn === "false" ? 1 : undefined,
      series,
      bedNumber,
      atten: atten !== undefined,
      meals: meals !== undefined,
      remark,
      roomId,
      source,
      event,
      sortBy,
      sortOrder: sortOrder === "ASC" ? "ASC" : "DESC",
      cardId: cardId || caresId,
    });
  }

  @Get("manual")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "List only manually-entered attendance records (source=manual)",
  })
  @ApiQuery({
    name: "page",
    required: false,
    example: 1,
    description: "Page number (default: 1)",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 50,
    description: "Results per page (default: 50)",
  })
  @ApiQuery({
    name: "startdate",
    required: false,
    example: "2024-01-01",
    description: "Start date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "enddate",
    required: false,
    example: "2024-12-31",
    description: "End date filter (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "enrollId",
    required: false,
    example: "1001",
    description: "Filter by client enroll ID",
  })
  @ApiQuery({
    name: "clientName",
    required: false,
    description: "Search by client name",
  })
  @ApiQuery({
    name: "bedNumber",
    required: false,
    description: "Filter by bed number",
  })
  @ApiQuery({
    name: "machinetype",
    required: false,
    description: "Filter by machine type",
  })
  @ApiQuery({
    name: "machinefor",
    required: false,
    description: "Filter by machine purpose",
  })
  @ApiQuery({
    name: "checkIn",
    required: false,
    enum: ["true", "false"],
    description: "true = arrival; false = departure",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiQuery({
    name: "atten",
    required: false,
    description: "Exclude meal-related records when present",
  })
  @ApiQuery({
    name: "meals",
    required: false,
    description: "Show only meal-related records when present",
  })
  @ApiQuery({
    name: "remark",
    required: false,
    example: "Lunch",
    description: "Filter by specific remark value",
  })
  @ApiQuery({
    name: "roomNumber",
    required: false,
    example: "101",
    description: "Filter by room number",
  })
  @ApiQuery({
    name: "sortBy",
    required: false,
    description: "Sort field (e.g. roomNumber, arriveTime)",
  })
  @ApiQuery({
    name: "sortOrder",
    required: false,
    enum: ["ASC", "DESC"],
    description: "Sort direction",
  })
  @ApiQuery({
    name: "cardId",
    required: false,
    description: "Filter by client card ID (CARES ID)",
  })
  @ApiQuery({
    name: "caresId",
    required: false,
    description: "Filter by client CARES ID (card ID)",
  })
  @ApiResponse({
    status: 200,
    description: "Paginated manual attendance records",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getManualAttendance(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("startdate") startDate?: string,
    @Query("enddate") endDate?: string,
    @Query("enrollId") enrollId?: string,
    @Query("clientName") clientName?: string,
    @Query("bedNumber") bedNumber?: string,
    @Query("machinetype") machineType?: string,
    @Query("machinefor") machineFor?: string,
    @Query("checkIn") checkIn?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Query("atten") atten?: string,
    @Query("meals") meals?: string,
    @Query("remark") remark?: string,
    @Query("roomNumber") roomNumber?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("cardId") cardId?: string,
    @Query("caresId") caresId?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;
    const userRole = req?.user?.role;
    const tokenShelterId = req?.user?.shelterId;
    const scope = resolveListScope(
      userRole,
      req?.user?.userId,
      tokenShelterId,
      shelterIdParam?.trim() || undefined,
    );

    let roomId: string | undefined;
    if (roomNumber) {
      const room = await this.roomService.findByRoomNumber(
        roomNumber,
        scope.shelterId,
      );
      if (room) {
        roomId = room.id.toString();
      }
    }

    return this.attendanceService.findAll({
      page: pageNum,
      limit: limitNum,
      shelterId: scope.shelterId,
      companyId: scope.companyId,
      startDate,
      endDate,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName,
      bedNumber,
      machineType,
      machineFor,
      checkIn: checkIn === "true" ? 0 : checkIn === "false" ? 1 : undefined,
      source: "manual",
      atten: atten !== undefined,
      meals: meals !== undefined,
      remark,
      roomId,
      sortBy,
      sortOrder: sortOrder as "ASC" | "DESC" | undefined,
      cardId: cardId || caresId,
    });
  }

  @Get("report")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get a filtered attendance report (shelter-scoped)",
  })
  @ApiQuery({
    name: "page",
    required: false,
    example: 1,
    description: "Page number (default: 1)",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 50,
    description: "Results per page (default: 50)",
  })
  @ApiQuery({
    name: "enrollId",
    required: false,
    example: "1001",
    description: "Filter by enroll ID",
  })
  @ApiQuery({
    name: "clientName",
    required: false,
    description: "Search by client name",
  })
  @ApiQuery({
    name: "machineType",
    required: false,
    description: "Filter by machine type",
  })
  @ApiQuery({
    name: "checkIn",
    required: false,
    enum: ["true", "false"],
    description: "true = arrival; false = departure",
  })
  @ApiQuery({
    name: "series",
    required: false,
    description: "Filter by device series",
  })
  @ApiQuery({
    name: "startdate",
    required: false,
    example: "2024-01-01",
    description: "Start date (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "enddate",
    required: false,
    example: "2024-12-31",
    description: "End date (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin or company)",
  })
  @ApiQuery({
    name: "cardId",
    required: false,
    description: "Filter by client card ID (CARES ID)",
  })
  @ApiQuery({
    name: "caresId",
    required: false,
    description: "Filter by client CARES ID (card ID)",
  })
  @ApiResponse({ status: 200, description: "Paginated attendance report" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAttendanceReport(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("enrollId") enrollId?: string,
    @Query("clientName") clientName?: string,
    @Query("machineType") machineType?: string,
    @Query("checkIn") checkIn?: string,
    @Query("series") series?: string,
    @Query("startdate") startDate?: string,
    @Query("enddate") endDate?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Query("cardId") cardId?: string,
    @Query("caresId") caresId?: string,
    @Request() req?: any,
  ) {
    const pageNum = page ? parseInt(page, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );

    return this.attendanceService.getAttendanceReport({
      page: pageNum,
      limit: limitNum,
      companyId: scope.companyId,
      shelterId: scope.shelterId,
      enrollId: enrollId ? parseInt(enrollId, 10) : undefined,
      clientName,
      machineType,
      checkIn: checkIn === "true" ? 0 : checkIn === "false" ? 1 : undefined,
      series,
      startDate,
      endDate,
      cardId: cardId || caresId,
    });
  }

  @Get("date-range")
  @ApiOperation({
    summary: "Get attendance records within a date range (shelter-scoped)",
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
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin or company)",
  })
  @ApiResponse({
    status: 200,
    description: "Attendance records within the date range",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByDateRange(
    @Query("startDate") startDate: string,
    @Query("endDate") endDate: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.attendanceService.findByDateRange(startDate, endDate, scope);
  }

  @Get("staff/:staffId")
  @ApiOperation({
    summary: "Get attendance records for a client by numeric staff ID",
  })
  @ApiParam({
    name: "staffId",
    description: "Numeric staff/client ID",
    example: "42",
  })
  @ApiResponse({
    status: 200,
    description: "Attendance records for the client",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffId(
    @Param("staffId") staffId: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.attendanceService.findByStaffId(parseInt(staffId, 10), scope);
  }

  @Get("staff-number/:staffNumber")
  @ApiOperation({
    summary: "Get attendance records for a client by staff number",
  })
  @ApiParam({
    name: "staffNumber",
    description: "Staff number string",
    example: "STF-0042",
  })
  @ApiResponse({
    status: 200,
    description: "Attendance records for the client",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffNumber(
    @Param("staffNumber") staffNumber: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.attendanceService.findByStaffNumber(staffNumber, scope);
  }

  @Get("customer/:customerId")
  @ApiOperation({
    summary: "Get attendance records for a client by customer ID",
  })
  @ApiParam({
    name: "customerId",
    description: "Numeric customer ID",
    example: "99",
  })
  @ApiResponse({
    status: 200,
    description: "Attendance records for the client",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCustomerId(
    @Param("customerId") customerId: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const scope = resolveListScope(
      req?.user?.role,
      req?.user?.userId,
      req?.user?.shelterId,
      shelterIdParam,
    );
    return this.attendanceService.findByCustomerId(
      parseInt(customerId, 10),
      scope,
    );
  }

  @Get("debug/check-series/:series")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Debug – check whether a device series is mapped to the current shelter",
  })
  @ApiParam({
    name: "series",
    description: "Device series number",
    example: "ABC123",
  })
  @ApiResponse({ status: 200, description: "Series mapping debug info" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkSeries(@Param("series") series: string, @Request() req?: any) {
    const shelterId = req?.user?.shelterId;
    return this.attendanceService.checkDeviceSeriesMapping(series, shelterId);
  }
}
