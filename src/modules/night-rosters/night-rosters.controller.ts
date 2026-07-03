import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Query,
  Req,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
  ApiQuery,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { NightRostersService } from "./night-rosters.service";
import { UploadNightRosterDto } from "./dto/upload-night-roster.dto";
import { CreateNightRosterEmployeeSelectionDto } from "./dto/create-night-roster-employee-selection.dto";
import { SaveNightRosterClientChecksDto } from "./dto/save-night-roster-client-checks.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Night Rosters")
@ApiBearerAuth()
@Controller("night-rosters")
@UseGuards(JwtAuthGuard)
export class NightRostersController {
  constructor(private readonly nightRostersService: NightRostersService) {}

  @Post("upload")
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor("file"))
  @ApiOperation({
    summary:
      "Upload a night roster PDF (supports multipart/form-data or base64 JSON payload)",
  })
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiBody({
    description: "Upload PDF file or base64 string",
    required: true,
    schema: {
      type: "object",
      properties: {
        file: {
          type: "string",
          format: "binary",
          description:
            "PDF file to upload (for multipart/form-data) OR base64 string (for JSON)",
        },
        fileName: {
          type: "string",
          description:
            "Original name of the file (required if uploading via base64 JSON)",
        },
        dailyRosterId: {
          type: "string",
          format: "uuid",
          description: "The ID of the daily roster row being uploaded",
        },
        staffName: {
          type: "string",
          description:
            "Optional name of the staff person downloading/uploading the roster",
        },
        supervisorName: {
          type: "string",
          description:
            "Optional name of the supervisor selected from the dropdown",
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: "Night roster uploaded successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Invalid upload payload or file type",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadRoster(
    @Req() req: any,
    @UploadedFile() file?: any,
    @Body() dto?: UploadNightRosterDto,
  ) {
    const userId = req.user?.userId;
    const dailyRosterId = file
      ? (req.body?.dailyRosterId || dto?.dailyRosterId)
      : dto?.dailyRosterId;

    if (!dailyRosterId) {
      throw new BadRequestException("dailyRosterId is required");
    }

    let companyId: string;
    if (isAdminRole(req.user?.role, req.user?.customRole)) {
      const selection = await this.nightRostersService.getSelectionById(dailyRosterId);
      if (!selection) {
        throw new BadRequestException(`Employee selection with ID ${dailyRosterId} not found`);
      }
      companyId = selection.companyId;
    } else {
      companyId = req.user?.role === "company" ? userId : req.user?.companyId;
      if (!companyId) {
        throw new BadRequestException("Company ID not found in token");
      }
    }

    // 1. Multipart/form-data Multer file upload
    if (file) {
      const dailyRosterId = req.body?.dailyRosterId || dto?.dailyRosterId;
      if (!dailyRosterId) {
        throw new BadRequestException("dailyRosterId is required");
      }
      const staffName = req.body?.staffName || dto?.staffName;
      const supervisorName = req.body?.supervisorName || dto?.supervisorName;
      return this.nightRostersService.uploadRosterFile(
        file,
        dailyRosterId,
        companyId,
        userId,
        staffName,
        supervisorName,
      );
    }

    // 2. Base64 JSON upload fallback
    if (dto && dto.file) {
      return this.nightRostersService.uploadRosterBase64(
        dto,
        companyId,
        userId,
      );
    }

    throw new BadRequestException("Roster file or base64 data is required");
  }

  @Post("sync")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Sync latest 24-hour bed assignment data into the night roster snapshot table",
  })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        shelterId: {
          type: "string",
          format: "uuid",
          description: "Optional shelter ID to limit the sync to one facility",
        },
        companyId: {
          type: "string",
          format: "uuid",
          description: "Optional company ID (required for administrative roles)",
        },
      },
    },
  })
  @ApiResponse({
    status: 201,
    description: "Night roster snapshot created successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNightRoster(
    @Req() req: any,
    @Body("shelterId") shelterId?: string,
    @Body("companyId") companyIdBody?: string,
  ) {
    const userId = req.user?.userId;
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      companyIdBody,
      shelterId,
    );

    return this.nightRostersService.syncNightRoster(
      companyId,
      shelterId,
      userId,
    );
  }

  @Get("daily-rosters")
  @ApiOperation({
    summary:
      "Get daily active night rosters for the user's company (optional shelter/date filters)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter rosters by shelter ID",
  })
  @ApiQuery({
    name: "companyId",
    required: false,
    description: "Company ID (required for administrative roles)",
  })
  @ApiQuery({
    name: "startDate",
    required: false,
    description: "Filter rosters created on or after this date (YYYY-MM-DD)",
  })
  @ApiQuery({
    name: "endDate",
    required: false,
    description: "Filter rosters created on or before this date (YYYY-MM-DD)",
  })
  @ApiResponse({ status: 200, description: "List of daily active night rosters" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getDailyRosters(
    @Req() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("companyId") companyIdQuery?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
  ) {
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      companyIdQuery,
      shelterId,
    );

    const dailyRosters = await this.nightRostersService.getDailyRosters(
      companyId,
      shelterId,
      startDate,
      endDate,
    );

    // Flatten and deduplicate assignments keeping the latest snapshot date's assignment per bed per date
    const uniqueAssignments = new Map<string, any>();

    for (const roster of dailyRosters) {
      const rosterDateObj = roster.rosterDate instanceof Date ? roster.rosterDate : new Date(roster.rosterDate);
      const rosterDateStr = rosterDateObj.toISOString().split("T")[0];
      const assignments = roster.data?.assignments || [];
      for (const assignment of assignments) {
        if (!assignment.enrollId) continue;
        const key = `${rosterDateStr}:${assignment.shelterId || roster.shelterId || ""}:${assignment.roomId || ""}:${assignment.bedNumber || ""}`.toLowerCase();
        const existing = uniqueAssignments.get(key);
        if (
          !existing ||
          rosterDateObj > new Date(existing._rosterDate)
        ) {
          let attendanceVal: string | null = null;
          if (assignment.attendance === "present") {
            attendanceVal = "present";
          } else if (assignment.attendance === "has_pass" || assignment.attendance === "pass") {
            attendanceVal = "has_pass";
          } else if (assignment.attendance === "absent") {
            attendanceVal = "absent";
          }

          uniqueAssignments.set(key, {
            date: rosterDateObj.toISOString(),
            rosterDate: rosterDateObj.toISOString(),
            _rosterDate: rosterDateObj,
            facilityName: (assignment.facilityName ?? assignment.facility) || null,
            unitBed:
              assignment.unitBed ||
              `${assignment.roomNumber || ""}/${assignment.bedNumber || ""}`.replace(
                /^\/|\/$/,
                "",
              ),
            floor: assignment.floor ?? null,
            status: assignment.status ?? null,
            clientName: assignment.clientName ?? null,
            caresId: assignment.caresId ?? null,
            enrollId: assignment.enrollId ? Number(assignment.enrollId) : null,
            attendance: attendanceVal,
          });
        }
      }
    }

    return Array.from(uniqueAssignments.values()).map(({ _rosterDate, ...rest }) => rest);
  }

  @Post("employee-selections")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Record a selected employee for night roster confirmation",
  })
  @ApiBody({ type: CreateNightRosterEmployeeSelectionDto })
  @ApiResponse({
    status: 201,
    description: "Employee selection recorded successfully",
  })
  async createEmployeeSelection(
    @Req() req: any,
    @Body() dto: CreateNightRosterEmployeeSelectionDto,
  ) {
    const userId = req.user?.userId;
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      dto.payload?.companyId as string || undefined,
      undefined,
      dto.employeeId,
    );

    const selectedBy = userId;

    return this.nightRostersService.createEmployeeSelection(
      dto,
      companyId,
      selectedBy,
    );
  }

  @Get("employee-selections")
  @ApiOperation({
    summary:
      "Get employee selections with employee name, facility name, and selection details",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiQuery({
    name: "companyId",
    required: false,
    description: "Filter by company ID (for administrative roles)",
  })
  @ApiQuery({
    name: "employeeId",
    required: false,
    description: "Filter by selected employee ID",
  })
  @ApiQuery({
    name: "page",
    required: false,
    example: 1,
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 15,
  })
  @ApiResponse({ status: 200, description: "List of employee selections" })
  async getEmployeeSelections(
    @Req() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("companyId") companyIdQuery?: string,
    @Query("employeeId") employeeId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      companyIdQuery,
      shelterId,
      employeeId,
    );

    const pageNum = parseInt(page || "1", 10);
    const limitNum = parseInt(limit || "15", 10);

    const result = await this.nightRostersService.getEmployeeSelections(
      companyId,
      shelterId,
      employeeId,
      pageNum,
      limitNum,
    );

    return {
      ...result,
      data: result.data.map((selection: any) => ({
        id: selection.id,
        employeeId: selection.employeeId,
        employeeName: selection.employeeName,
        facilityName: selection.facilityName,
        keyName: selection.selectedByName,
        selectedAt: selection.selectedAt,
        confirmed: selection.confirmed,
        createdAt: selection.createdAt,
        isUploaded: selection.isUploaded,
        fileUrl: selection.fileUrl,
        fileName: selection.fileName,
        uploadedAt: selection.uploadedAt,
      })),
    };
  }

  @Patch("employee-selections/:id/confirm")
  @ApiOperation({ summary: "Confirm a selected employee record" })
  @ApiResponse({ status: 200, description: "Employee selection confirmed" })
  async confirmEmployeeSelection(@Req() req: any, @Param("id") id: string) {
    const userId = req.user?.userId;
    let companyId: string;
    if (isAdminRole(req.user?.role, req.user?.customRole)) {
      const selection = await this.nightRostersService.getSelectionById(id);
      if (!selection) {
        throw new BadRequestException("Selection not found");
      }
      companyId = selection.companyId;
    } else {
      companyId = req.user?.role === "company" ? userId : req.user?.companyId;
      if (!companyId) {
        throw new BadRequestException("Company ID not found in token");
      }
    }

    const confirmedBy = userId;
    const confirmedByName = req.user?.name || req.user?.email || null;

    return this.nightRostersService.confirmEmployeeSelection(
      id,
      companyId,
      confirmedBy,
      confirmedByName,
    );
  }

  @Get()
  @ApiOperation({
    summary:
      "Get all night rosters for the user's company (supports optional shelter filter)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter rosters by shelter ID",
  })
  @ApiQuery({
    name: "companyId",
    required: false,
    description: "Company ID (required for administrative roles)",
  })
  @ApiResponse({ status: 200, description: "List of night rosters" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getRosters(
    @Req() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("companyId") companyIdQuery?: string,
  ) {
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      companyIdQuery,
      shelterId,
    );

    return this.nightRostersService.getRosters(companyId, shelterId);
  }

  @Get("client-checks")
  @ApiOperation({
    summary:
      "Get client checks (presence, active pass, or absent) for a specific shelter and date",
  })
  @ApiQuery({
    name: "shelterId",
    required: true,
    description: "The shelter ID to get checks for",
  })
  @ApiQuery({
    name: "companyId",
    required: false,
    description: "Company ID (required for administrative roles)",
  })
  @ApiQuery({
    name: "date",
    required: false,
    description: "Optional date of the roster checks (YYYY-MM-DD)",
  })
  @ApiResponse({ status: 200, description: "List of client checks" })
  async getClientChecks(
    @Req() req: any,
    @Query("shelterId") shelterId: string,
    @Query("companyId") companyIdQuery?: string,
    @Query("date") date?: string,
  ) {
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      companyIdQuery,
      shelterId,
    );

    if (!shelterId) {
      throw new BadRequestException("shelterId is required");
    }

    return this.nightRostersService.getClientChecks(companyId, shelterId, date, req.user?.userId);
  }

  @Post("client-checks")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Save client check statuses for a daily night roster",
  })
  @ApiBody({ type: SaveNightRosterClientChecksDto })
  @ApiResponse({ status: 200, description: "Client checks saved successfully" })
  async saveClientChecks(
    @Req() req: any,
    @Body() dto: SaveNightRosterClientChecksDto,
  ) {
    const userId = req.user?.userId;
    const companyId = await this.nightRostersService.resolveCompanyId(
      req.user,
      (dto as any).companyId || undefined,
      dto.shelterId,
    );

    const checkedByName = req.user?.name || req.user?.email || null;

    return this.nightRostersService.saveClientChecks(
      dto,
      companyId,
      userId,
      checkedByName,
    );
  }
}
