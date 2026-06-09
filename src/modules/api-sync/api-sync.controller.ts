import {
  Controller,
  Get,
  Query,
  HttpCode,
  HttpStatus,
  Request,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";
import { ApiSyncService } from "./api-sync.service";

@ApiTags("API Sync")
@ApiBearerAuth()
@Controller("api-sync")
export class ApiSyncController {
  constructor(private readonly apiSyncService: ApiSyncService) {}

  @Get("check")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Check whether a specific sync module is within its rate limit and allowed to call the external API",
  })
  @ApiQuery({
    name: "module",
    required: true,
    example: "ATTENDANCE",
    description:
      "Module name. Valid: ATTENDANCE, DEPARTMENTS, CLIENTS, DEVICES",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID (admin); defaults to token shelter",
  })
  @ApiResponse({ status: 200, description: "Rate limit status for the module" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkRateLimit(
    @Query("module") module: string,
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const shelterId = shelterIdParam || req?.user?.shelterId;
    if (!module) {
      return {
        error:
          "Module is required. Valid modules: ATTENDANCE, DEPARTMENTS, CLIENTS, DEVICES",
      };
    }
    return this.apiSyncService.checkRateLimit(module, shelterId);
  }

  @Get("status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get the last sync status for all modules for a shelter",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID (admin); defaults to token shelter",
  })
  @ApiResponse({ status: 200, description: "Sync status for all modules" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getSyncStatus(
    @Query("shelterId") shelterIdParam?: string,
    @Request() req?: any,
  ) {
    const shelterId = shelterIdParam || req?.user?.shelterId;
    return this.apiSyncService.getSyncStatus(shelterId);
  }

  @Get("logs")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get paginated sync logs optionally filtered by module and status",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 20 })
  @ApiQuery({
    name: "module",
    required: false,
    example: "ATTENDANCE",
    description: "Filter by module name",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiQuery({
    name: "status",
    required: false,
    example: "SUCCESS",
    enum: ["SUCCESS", "FAILURE", "SKIPPED"],
    description: "Filter by sync result status",
  })
  @ApiResponse({ status: 200, description: "Paginated sync log entries" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getSyncLogs(
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("module") module?: string,
    @Query("shelterId") shelterIdParam?: string,
    @Query("status") status?: string,
    @Request() req?: any,
  ) {
    const shelterId = shelterIdParam || req?.user?.shelterId;
    return this.apiSyncService.getSyncLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      module,
      shelterId,
      status,
    });
  }
}
