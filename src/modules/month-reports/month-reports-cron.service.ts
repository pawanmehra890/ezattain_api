import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { MonthReportsService } from './month-reports.service';
import { CreateMonthReportDto } from './dto/create-month-report.dto';

interface YunattMonthReportApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: {
    total: number;
    rows: YunattMonthReportRecord[];
  };
}

interface YunattMonthReportRecord {
  departmentName: string;
  staffName: string;
  staffNumber: string;
  staffId: number;
  totalShould: number;
  totalOnTime: number;
  totalLeave: number;
  totalLeaveHour: number;
  totalHoliday: number;
  totalHolidayHour: number;
  totalVacation: number;
  totalVacationHour: number;
  totalAbsent: number;
  totalLate: number;
  totalLateMinute: number;
  totalLv: number;
  totalLvMinute: number;
  totalNormalOvertimeHour: number;
  totalWeekendOvertimeHour: number;
  totalHolidayOvertimeHour: number;
  totalTrip: number;
  totalTripHour: number;
  totalAbsentHour: number;
  totalWorkHour: number;
  totalOvertimeHour: number;
}

@Injectable()
export class MonthReportsCronService {
  private readonly logger = new Logger(MonthReportsCronService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly monthReportsService: MonthReportsService,
  ) { }

  // Cron job removed - use manual sync only
  // @Cron('*/5 * * * *')
  // async handleCron() {
  //   try {
  //     await this.syncMonthReportData();
  //   } catch (error) {
  //     this.logger.error(`Error syncing month report data: ${error.message}`, error.stack);
  //   }
  // }

  async syncMonthReportData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Month report sync skipped — Yunatt API is temporarily disabled.');
    return;
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    // Get current month in YYYY-MM format
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    let pageNum = 1;
    let totalSynced = 0;
    let hasMore = true;

    while (hasMore) {
      try {
        // Build URL with query parameters
        const url = `${baseUrl}/getMonthReport?apiToken=${apiToken}&cusId=${customerId}&month=${currentMonth}&pageNum=${pageNum}&limit=${pageLimit}`;

        const response = await firstValueFrom(
          this.httpService.get<YunattMonthReportApiResponse>(url)
        );

        if (response.data.result !== 200) {
          // Any error - wait 10 seconds then throw error
          if (response.data.errCode === 400005) {
            this.logger.error(`Rate limit error (too many requests) detected. Waiting 10 seconds then stopping.`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            throw new Error('Rate limit error (too many requests): Too many requests, please try again later.');
          } else {
            this.logger.error(`API error: ${response.data.msg} (errCode: ${response.data.errCode}). Waiting 10 seconds then stopping.`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
          }
        }

        if (!response.data.data || !response.data.data.rows || response.data.data.rows.length === 0) {
          hasMore = false;
          break;
        }

        // Transform Yunatt records to month report DTOs
        const monthReportRecords: CreateMonthReportDto[] = response.data.data.rows.map((record, index) => {
          // Generate a stable unique ID for each record (using staffId + month)
          // Format: staffId + month(YYYYMM) + index
          const monthStr = currentMonth.replace(/-/g, ''); // e.g., 202512
          const uniqueId = parseInt(`${record.staffId}${monthStr}${index}`, 10);

          return {
            id: uniqueId,
            staffId: record.staffId,
            staffName: record.staffName || '',
            staffNumber: record.staffNumber || '',
            departmentName: record.departmentName || '',
            month: currentMonth,
            totalShould: record.totalShould || 0,
            totalOnTime: record.totalOnTime || 0,
            totalLeave: record.totalLeave || 0,
            totalLeaveHour: record.totalLeaveHour || 0,
            totalHoliday: record.totalHoliday || 0,
            totalHolidayHour: record.totalHolidayHour || 0,
            totalVacation: record.totalVacation || 0,
            totalVacationHour: record.totalVacationHour || 0,
            totalAbsent: record.totalAbsent || 0,
            totalLate: record.totalLate || 0,
            totalLateMinute: record.totalLateMinute || 0,
            totalLv: record.totalLv || 0,
            totalLvMinute: record.totalLvMinute || 0,
            totalNormalOvertimeHour: record.totalNormalOvertimeHour || 0,
            totalWeekendOvertimeHour: record.totalWeekendOvertimeHour || 0,
            totalHolidayOvertimeHour: record.totalHolidayOvertimeHour || 0,
            totalTrip: record.totalTrip || 0,
            totalTripHour: record.totalTripHour || 0,
            totalAbsentHour: record.totalAbsentHour || 0,
            totalWorkHour: record.totalWorkHour || 0,
            totalOvertimeHour: record.totalOvertimeHour || 0,
            customerId: parseInt(customerId, 10),
            remark: '',
          } as CreateMonthReportDto;
        });

        // Sync to local database using bulk create
        const result = await this.monthReportsService.bulkCreate({ rows: monthReportRecords });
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

    console.log(`[CRON] Month report sync completed. Total records synced: ${totalSynced}`);
  }

  // Manual trigger method for testing
  async triggerSync() {
    this.logger.log('Manual sync triggered');
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const url = `${baseUrl}/getMonthReport?apiToken=${apiToken}&cusId=${customerId}&month=${currentMonth}&pageNum=1&limit=${pageLimit}`;
    this.logger.log(`🔗 Calling API URL: ${url}`);
    await this.syncMonthReportData();
  }
}

