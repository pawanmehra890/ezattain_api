import { Controller, Get, Param, Query, UseGuards, NotFoundException } from "@nestjs/common";
import { AuditLogsService } from "./audit-logs.service";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";

@Controller("audit-logs")
@UseGuards(RolesGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Roles("admin")
  findAll(
    @Query("page") page: number = 1,
    @Query("limit") limit: number = 20,
    @Query("userId") userId?: string,
    @Query("module") module?: string,
    @Query("action") action?: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string,
  ) {
    return this.auditLogsService.findAll(page, limit, {
      userId,
      module,
      action,
      startDate,
      endDate,
    });
  }

  @Get(":id")
  @Roles("admin")
  async findOne(@Param("id") id: string) {
    const log = await this.auditLogsService.findOne(id);
    if (!log) {
      throw new NotFoundException(`Audit log with ID ${id} not found`);
    }
    return log;
  }
}
