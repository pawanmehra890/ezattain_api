import { Controller, Get, Query, HttpCode, HttpStatus, Request } from '@nestjs/common';
import { ApiSyncService } from './api-sync.service';

@Controller('api-sync')
export class ApiSyncController {
  constructor(private readonly apiSyncService: ApiSyncService) {}

  // Check if a specific module API can be called (rate limit check)
  // GET /api/api-sync/check?module=ATTENDANCE&facilityId=xxx
  @Get('check')
  @HttpCode(HttpStatus.OK)
  async checkRateLimit(
    @Query('module') module: string,
    @Query('facilityId') facilityIdParam?: string,
    @Request() req?: any,
  ) {
    const facilityId = facilityIdParam || req?.user?.facilityId;
    
    if (!module) {
      return {
        error: 'Module is required. Valid modules: ATTENDANCE, DEPARTMENTS, CLIENTS, DEVICES',
      };
    }

    return this.apiSyncService.checkRateLimit(module, facilityId);
  }

  // Get sync status for all modules
  // GET /api/api-sync/status?facilityId=xxx
  @Get('status')
  @HttpCode(HttpStatus.OK)
  async getSyncStatus(
    @Query('facilityId') facilityIdParam?: string,
    @Request() req?: any,
  ) {
    const facilityId = facilityIdParam || req?.user?.facilityId;
    return this.apiSyncService.getSyncStatus(facilityId);
  }

  // Get sync logs with pagination
  // GET /api/api-sync/logs?page=1&limit=20&module=ATTENDANCE&facilityId=xxx&status=SUCCESS
  @Get('logs')
  @HttpCode(HttpStatus.OK)
  async getSyncLogs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('module') module?: string,
    @Query('facilityId') facilityIdParam?: string,
    @Query('status') status?: string,
    @Request() req?: any,
  ) {
    const facilityId = facilityIdParam || req?.user?.facilityId;
    
    return this.apiSyncService.getSyncLogs({
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      module,
      facilityId,
      status,
    });
  }
}
