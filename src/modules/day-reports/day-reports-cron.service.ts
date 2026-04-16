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
  private isRunning = false; // concurrency guard

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly dayReportsService: DayReportsService,
  ) { }

  async syncDayReportData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Day report sync skipped — Yunatt API is temporarily disabled.');
    return;

    // Concurrency guard
    if (this.isRunning) {
      this.logger.warn('[CRON] Day report sync already running — skipping this trigger.');
      return;
    }
    this.isRunning = true;

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || '';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    if (!apiToken || !customerId) {
      this.logger.warn('No Yunatt API credentials configured — skipping day report sync.');
      this.isRunning = false;
      return;
    }

    const now = new Date();
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    let pageNum = 1, totalSynced = 0, hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getDayReport?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
          const response = await firstValueFrom(this.httpService.get<YunattDayReportApiResponse>(url));

          if (response.data.result !== 200) {
            if (response.data.errCode === 400005) {
              await new Promise(r => setTimeout(r, 10000));
              throw new Error('Rate limit error: Too many requests.');
            }
            throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
          }

          if (!response.data.data?.rows?.length) { hasMore = false; break; }

          const dayReportRecords: CreateDayReportDto[] = response.data.data.rows.map((record, index) => {
            const dayStr = (record.day || currentDate).replace(/-/g, '');
            const staffNum = record.staffNumber || `${index}`;
            const uniqueId = record.id || parseInt(`${staffNum.replace(/\D/g, '').slice(-6)}${dayStr.slice(-4)}`, 10) || Date.now() + index;
            return {
              id: uniqueId, staffId: record.staffId, staffName: record.staffName || '',
              staffNumber: record.staffNumber || '', departmentId: record.departmentId,
              departmentName: record.departmentName || '', date: record.day || '',
              dateStr: record.day || currentDate,
              totalShould: record.should || 0, totalOnTime: record.ontime || 0,
              totalLeave: record.leave || 0, totalLeaveHour: record.leaveHour || 0,
              totalAbsent: record.absent || 0, totalAbsentHour: record.absentHour || 0,
              totalLate: record.late || 0, totalLateMinute: record.lateMinute || 0,
              totalWorkHour: record.workHour || 0, customerId: record.customerId || parseInt(customerId, 10),
              remark: record.remark || '',
            } as CreateDayReportDto;
          });

          const result = await this.dayReportsService.bulkCreate({ rows: dayReportRecords });
          totalSynced += result.results.created + result.results.updated;

          const totalRecords = response.data.data.total;
          if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= totalRecords) hasMore = false;
          else pageNum++;

        } catch (error) {
          if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
          if (error.code === 'ECONNABORTED') await new Promise(r => setTimeout(r, 10000));
          throw new Error(`Network error: ${error.message}`);
        }
      }
      this.logger.log(`[CRON] Day report sync completed. Total: ${totalSynced}`);
    } finally {
      this.isRunning = false;
    }
  }

  async triggerSync() { await this.syncDayReportData(); }
}

