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
  private isRunning = false; // concurrency guard

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly monthReportsService: MonthReportsService,
  ) { }

  async syncMonthReportData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Month report sync skipped — Yunatt API is temporarily disabled.');
    return;

    if (this.isRunning) { this.logger.warn('[CRON] Month report sync already running — skipping.'); return; }
    this.isRunning = true;

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || '';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    if (!apiToken || !customerId) {
      this.logger.warn('No Yunatt API credentials configured — skipping month report sync.');
      this.isRunning = false; return;
    }

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let pageNum = 1, totalSynced = 0, hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getMonthReport?apiToken=${apiToken}&cusId=${customerId}&month=${currentMonth}&pageNum=${pageNum}&limit=${pageLimit}`;
          const response = await firstValueFrom(this.httpService.get<YunattMonthReportApiResponse>(url));

          if (response.data.result !== 200) {
            if (response.data.errCode === 400005) { await new Promise(r => setTimeout(r, 10000)); throw new Error('Rate limit error: Too many requests.'); }
            throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
          }

          if (!response.data.data?.rows?.length) { hasMore = false; break; }

          const monthStr = currentMonth.replace(/-/g, '');
          const monthReportRecords: CreateMonthReportDto[] = response.data.data.rows.map((record, index) => ({
            id: parseInt(`${record.staffId}${monthStr.slice(-4)}${index}`, 10),
            staffId: record.staffId, staffName: record.staffName || '', staffNumber: record.staffNumber || '',
            departmentName: record.departmentName || '', month: currentMonth,
            totalShould: record.totalShould || 0, totalOnTime: record.totalOnTime || 0,
            totalLeave: record.totalLeave || 0, totalLeaveHour: record.totalLeaveHour || 0,
            totalAbsent: record.totalAbsent || 0, totalAbsentHour: record.totalAbsentHour || 0,
            totalLate: record.totalLate || 0, totalLateMinute: record.totalLateMinute || 0,
            totalWorkHour: record.totalWorkHour || 0, totalOvertimeHour: record.totalOvertimeHour || 0,
            customerId: parseInt(customerId, 10), remark: '',
          } as CreateMonthReportDto));

          const result = await this.monthReportsService.bulkCreate({ rows: monthReportRecords });
          totalSynced += result.results.created + result.results.updated;

          const total = response.data.data.total;
          if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= total) hasMore = false;
          else pageNum++;

        } catch (error) {
          if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
          if (error.code === 'ECONNABORTED') await new Promise(r => setTimeout(r, 10000));
          throw new Error(`Network error: ${error.message}`);
        }
      }
      this.logger.log(`[CRON] Month report sync completed. Total: ${totalSynced}`);
    } finally {
      this.isRunning = false;
    }
  }

  async triggerSync() { await this.syncMonthReportData(); }

}
