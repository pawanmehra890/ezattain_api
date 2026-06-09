import {
  Controller,
  Get,
  Request,
  Query,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";
import { DashboardService } from "./dashboard.service";
import { resolveListScope } from "../../common/utils/company-scope.utils";
import { StaffFacilityScopeService } from "../../common/services/staff-facility-scope.service";

@ApiTags("Dashboard")
@ApiBearerAuth()
@Controller("dashboard")
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly staffFacilityScope: StaffFacilityScopeService,
  ) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get role-appropriate dashboard summary (admin / shelter / staff – determined from JWT)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter dashboard by shelter ID",
  })
  @ApiResponse({
    status: 200,
    description: "Dashboard summary object (structure varies by role)",
  })
  @ApiResponse({
    status: 400,
    description: "User role, shelter ID, or employee ID missing from token",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getDashboard(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    if (!userRole)
      throw new BadRequestException("User role not found in token");

    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      shelterId,
      shelterIdParam?.trim() || undefined,
    );

    if (userRole === "admin" || userRole === "team_member") {
      return this.dashboardService.getAdminDashboard(scope.shelterId);
    }
    if (userRole === "company") {
      const companyId = req.user?.userId;
      if (!companyId)
        throw new BadRequestException("Company ID not found in token");
      return this.dashboardService.getCompanyDashboard(
        companyId,
        scope.shelterId,
      );
    }
    if (userRole === "shelter") {
      const effectiveShelterId = scope.shelterId || shelterId;
      if (!effectiveShelterId)
        throw new BadRequestException("Shelter ID not found in token");
      return this.dashboardService.getShelterDashboard(effectiveShelterId);
    }
    if (userRole === "staff") {
      const effectiveShelterId = scope.shelterId || shelterId;
      if (!employeeId || !effectiveShelterId)
        throw new BadRequestException(
          "Employee ID or Shelter ID not found in token",
        );
      return this.dashboardService.getEmployeeDashboard(
        employeeId,
        effectiveShelterId,
      );
    }
    throw new BadRequestException("Invalid user role");
  }

  @Get("occupancy")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get bed occupancy report for the current shelter (or all shelters for admin)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin only)",
  })
  @ApiResponse({ status: 200, description: "Occupancy report data" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getOccupancyReport(@Request() req: any, @Query() query: any) {
    // Staff: honor the header-selected facility when it's mapped to them; the service
    // reads user.shelterId for non-admin/non-company roles, so resolve it here.
    if (req.user?.role === "staff") {
      const effectiveShelterId = await this.staffFacilityScope.resolveShelterId(
        req.user?.userId,
        req.user?.shelterId,
        query?.shelterId,
      );
      return this.dashboardService.getOccupancyReport(
        { ...req.user, shelterId: effectiveShelterId },
        query,
      );
    }
    return this.dashboardService.getOccupancyReport(req.user, query);
  }

  @Get("clients-report")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get client intake/registration trend report for a given period",
  })
  @ApiQuery({
    name: "period",
    required: false,
    example: "month",
    enum: ["week", "month", "quarter", "year"],
    description: "Reporting period (default: month)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin only)",
  })
  @ApiResponse({
    status: 200,
    description: "Client report with counts grouped by period",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getClientsReport(
    @Request() req: any,
    @Query("period") period?: string,
    @Query("shelterId") shelterId?: string,
  ) {
    const scope = resolveListScope(
      req.user?.role,
      req.user?.userId,
      req.user?.shelterId,
      shelterId,
    );
    // Staff: honor the header-selected facility when it's one of their mapped facilities.
    if (req.user?.role === "staff") {
      scope.shelterId = await this.staffFacilityScope.resolveShelterId(
        req.user?.userId,
        req.user?.shelterId,
        shelterId,
      );
    }
    return this.dashboardService.getClientsReport(period || "month", scope);
  }
}
