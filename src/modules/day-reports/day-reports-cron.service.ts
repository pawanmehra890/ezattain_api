import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { DayReportsService } from './day-reports.service';
import { CreateDayReportDto } from './dto/create-day-report.dto';

interface YunattDayReportApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: {
    total: number;
    rows: YunattDayReportRecord[];
  };
}

interface YunattDayReportRecord {
  day?: string;
  week?: string;
  shiftName?: string;
  work1?: string;
  work2?: string;
  work3?: string;
  rest?: boolean;
  should?: number;
  ontime?: number;
  leave?: number;
  leaveHour?: number;
  holiday?: number;
  holidayHour?: number;
  vacation?: number;
  vacationHour?: number;
  absent?: number;
  absentHour?: number;
  late?: number;
  lateMinute?: number;
  lv?: number;
  lvMinute?: number;
  normalOvertimeHour?: number;
  weekendOvertimeHour?: number;
  holidayOvertimeHour?: number;
  trip?: number;
  tripHour?: number;
  workHour?: number;
  staffName?: string;
  staffNumber?: string;
  departmentName?: string;
  staffId?: number;
  departmentId?: number;
  customerId?: number;
  id?: number;
  dateStr?: string;
  remark?: string;
}

@Injectable()
export class DayReportsCronService {
  private readonly logger = new Logger(DayReportsCronService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly dayReportsService: DayReportsService,
  ) { }

  // Cron job removed - use manual sync only
  // @Cron('*/5 * * * *')
  // async handleCron() {
  //   try {
  //     await this.syncDayReportData();
  //   } catch (error) {
  //     this.logger.error(`Error syncing day report data: ${error.message}`, error.stack);
  //     console.error(`[CRON] Day report sync error: ${error.message}`);
  //   }
  // }

  async syncDayReportData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Day report sync skipped — Yunatt API is temporarily disabled.');
    return;
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    // Get current date in YYYY-MM-DD format
    const now = new Date();
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const startDate = currentDate; // Current date
    const endDate = currentDate; // Current date (same as startDate)

    let pageNum = 1;
    let totalSynced = 0;
    let hasMore = true;

    while (hasMore) {
      try {
        // Build URL with query parameters (using lowercase startdate and enddate)
        const url = `${baseUrl}/getDayReport?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}`;

        const response = await firstValueFrom(
          this.httpService.get<YunattDayReportApiResponse>(url)
        );

        if (response.data.result !== 200) {
          // Any error - wait 10 seconds then throw error
          if (response.data.errCode === 400005) {
            this.logger.error(`Rate limit error (too many requests) detected. Waiting 10 seconds then stopping.`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            throw new Error('Rate limit error (too many requests): Too many requests, please try again later.');
          } else {
            this.logger.error(`API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode}). Waiting 10 seconds then stopping.`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            throw new Error(`API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
          }
        }

        if (!response.data.data || !response.data.data.rows || response.data.data.rows.length === 0) {
          hasMore = false;
          break;
        }

        // Transform Yunatt records to day report DTOs
        const dayReportRecords: CreateDayReportDto[] = response.data.data.rows.map((record, index) => {
          // Generate a stable unique ID for each record (using staffNumber + day + index)
          const dayStr = (record.day || startDate).replace(/-/g, '');
          const staffNum = record.staffNumber || `staff${index}`;
          const uniqueId = record.id || parseInt(`${staffNum.replace(/\D/g, '')}${dayStr}${index}`, 10) || parseInt(`${index}${Date.now()}`, 10);

          return {
            id: uniqueId,
            staffId: record.staffId,
            staffName: record.staffName || '',
            staffNumber: record.staffNumber || '',
            departmentId: record.departmentId,
            departmentName: record.departmentName || '',
            date: record.day || '',
            dateStr: record.day || startDate,
            totalShould: record.should || 0,
            totalOnTime: record.ontime || 0,
            totalLeave: record.leave || 0,
            totalLeaveHour: record.leaveHour || 0,
            totalHoliday: record.holiday || 0,
            totalHolidayHour: record.holidayHour || 0,
            totalVacation: record.vacation || 0,
            totalVacationHour: record.vacationHour || 0,
            totalAbsent: record.absent || 0,
            totalLate: record.late || 0,
            totalLateMinute: record.lateMinute || 0,
            totalLv: record.lv || 0,
            totalLvMinute: record.lvMinute || 0,
            totalNormalOvertimeHour: record.normalOvertimeHour || 0,
            totalWeekendOvertimeHour: record.weekendOvertimeHour || 0,
            totalHolidayOvertimeHour: record.holidayOvertimeHour || 0,
            totalTrip: record.trip || 0,
            totalTripHour: record.tripHour || 0,
            totalAbsentHour: record.absentHour || 0,
            totalWorkHour: record.workHour || 0,
            totalOvertimeHour: (record.normalOvertimeHour || 0) + (record.weekendOvertimeHour || 0) + (record.holidayOvertimeHour || 0),
            customerId: record.customerId || parseInt(customerId, 10),
            remark: record.remark || '',
          } as CreateDayReportDto;
        });

        // Sync to local database using bulk create
        const result = await this.dayReportsService.bulkCreate({ rows: dayReportRecords });
        totalSynced += result.results.created + result.results.updated;

        // Check if there are more pages
        const totalRecords = response.data.data.total;
        const currentPageRecords = response.data.data.rows.length;

        if (currentPageRecords < pageLimit || (pageNum * pageLimit) >= totalRecords) {
          hasMore = false;
        } else {
          pageNum++;
        }

        // Add a small delay between requests to avoid rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));

      } catch (error) {
        // Re-throw API errors
        if (error.message?.includes('Rate limit') || error.message?.includes('API error')) {
          throw error;
        }
        // Network errors - wait 10 seconds then throw
        this.logger.error(`Error fetching page ${pageNum}: ${error.message}`, error.stack);
        await new Promise(resolve => setTimeout(resolve, 10000));
        if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
          throw new Error('Request timeout: The API request took longer than 5 seconds');
        } else {
          throw new Error(`Network error: ${error.message || 'Failed to connect to the API server'}`);
        }
      }
    }

    console.log(`[CRON] Day report sync completed. Total records synced: ${totalSynced}`);
  }

  // Manual trigger method for testing
  async triggerSync() {
    this.logger.log('Manual sync triggered');
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    const now = new Date();
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const startDate = currentDate;
    const endDate = currentDate;

    const url = `${baseUrl}/getDayReport?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=1&limit=${pageLimit}`;
    this.logger.log(`🔗 Calling API URL: ${url}`);
    await this.syncDayReportData();
  }
}

