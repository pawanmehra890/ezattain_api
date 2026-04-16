import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { LeaveRecordsService } from './leave-records.service';
import { CreateLeaveRecordDto } from './dto/create-leave-record.dto';

interface YunattLeaveRecordApiResponse {
  result: number; errCode: number; msg: string;
  data: { total: number; rows: YunattLeaveRecordRecord[] };
}
interface YunattLeaveRecordRecord {
  id?: number; staffId?: number; typeName?: string;
  startTimeStr?: string; endTimeStr?: string;
  day?: number; reason?: string; remark?: string;
  passed?: number; customerId?: number;
  staffName?: string; staffNumber?: string;
}

@Injectable()
export class LeaveRecordsCronService {
  private readonly logger = new Logger(LeaveRecordsCronService.name);
  private isRunning = false; // concurrency guard

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly leaveRecordsService: LeaveRecordsService,
  ) { }

  async syncLeaveRecordData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Leave record sync skipped — Yunatt API is temporarily disabled.');
    return;

    if (this.isRunning) { this.logger.warn('[CRON] Leave record sync already running — skipping.'); return; }
    this.isRunning = true;

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || '';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    if (!apiToken || !customerId) {
      this.logger.warn('No Yunatt API credentials configured — skipping leave record sync.');
      this.isRunning = false; return;
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let pageNum = 1, totalSynced = 0, hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getLeaveRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
          const response = await firstValueFrom(this.httpService.get<YunattLeaveRecordApiResponse>(url));

          if (response.data.result !== 200) {
            if (response.data.errCode === 400005) { await new Promise(r => setTimeout(r, 10000)); throw new Error('Rate limit error: Too many requests.'); }
            throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
          }

          if (!response.data.data?.rows?.length) { hasMore = false; break; }

          const records: CreateLeaveRecordDto[] = response.data.data.rows.map((r, i) => ({
            id: r.id || Date.now() + i,
            staffId: r.staffId, staffName: r.staffName || '', staffNumber: r.staffNumber || '',
            typeName: r.typeName || '', startTimeStr: r.startTimeStr || '',
            endTimeStr: r.endTimeStr || '', days: r.day || 0,
            reason: r.reason || '', remark: r.remark || '',
            passed: r.passed ?? 0, customerId: r.customerId || parseInt(customerId, 10),
          } as CreateLeaveRecordDto));

          const result = await this.leaveRecordsService.bulkCreate({ rows: records });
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
      this.logger.log(`[CRON] Leave record sync completed. Total: ${totalSynced}`);
    } finally {
      this.isRunning = false;
    }
  }

  async triggerSync() { await this.syncLeaveRecordData(); }
}
