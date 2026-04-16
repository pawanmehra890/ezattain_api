import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { LeaveRecordsService } from './leave-records.service';
import { CreateLeaveRecordDto } from './dto/create-leave-record.dto';

interface YunattLeaveRecordApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: {
    total: number;
    rows: YunattLeaveRecordRecord[];
  };
}

interface YunattLeaveRecordRecord {
  id?: number;
  staffId?: number;
  oddNumbers?: string;
  genre?: number;
  typeId?: string;
  typeName?: string;
  startTime?: number;
  startTimeStr?: string;
  endTime?: number;
  endTimeStr?: string;
  day?: number;
  hour?: number;
  minute?: number;
  reason?: string;
  remark?: string;
  passed?: number;
  approveId?: number;
  approveTime?: number;
  inLongitude?: string;
  inLatitude?: string;
  inAddress?: string;
  outLongitude?: string;
  outLatitude?: string;
  outAddress?: string;
  gmtCreate?: number;
  gmtModified?: number;
  customerId?: number;
  staffIds?: string;
  staffName?: string;
  staffNumber?: string;
  approveName?: string;
  approveTimeStr?: string;
  processDtos?: any[];
  rightGenre?: boolean;
  rightTime?: boolean;
}

@Injectable()
export class LeaveRecordsCronService {
  private readonly logger = new Logger(LeaveRecordsCronService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly leaveRecordsService: LeaveRecordsService,
  ) { }

  // Cron job removed - use manual sync only
  // @Cron('*/9 * * * *')
  // async handleCron() {
  //   try {
  //     await this.syncLeaveRecordData();
  //   } catch (error) {
  //     this.logger.error(`Error syncing leave record data: ${error.message}`, error.stack);
  //     console.error(`[CRON] Leave Records sync error: ${error.message}`);
  //   }
  // }

  async syncLeaveRecordData() {
    // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
    this.logger.warn('[YUNATT_DISABLED] Leave record sync skipped — Yunatt API is temporarily disabled.');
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
        const url = `${baseUrl}/getLeaveRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}`;

        const response = await firstValueFrom(
          this.httpService.get<YunattLeaveRecordApiResponse>(url)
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

        // Transform Yunatt records to leave record DTOs
        const leaveRecordRecords: CreateLeaveRecordDto[] = response.data.data.rows.map((record) => {
          return {
            id: record.id || 0,
            staffId: record.staffId,
            oddNumbers: record.oddNumbers || '',
            genre: record.genre,
            typeId: record.typeId || '',
            typeName: record.typeName || '',
            startTime: record.startTime,
            startTimeStr: record.startTimeStr || '',
            endTime: record.endTime,
            endTimeStr: record.endTimeStr || '',
            day: record.day,
            hour: record.hour,
            minute: record.minute,
            reason: record.reason || '',
            remark: record.remark || '',
            passed: record.passed,
            approveId: record.approveId,
            approveTime: record.approveTime,
            inLongitude: record.inLongitude || '',
            inLatitude: record.inLatitude || '',
            inAddress: record.inAddress || '',
            outLongitude: record.outLongitude || '',
            outLatitude: record.outLatitude || '',
            outAddress: record.outAddress || '',
            gmtCreate: record.gmtCreate,
            gmtModified: record.gmtModified,
            customerId: record.customerId || parseInt(customerId, 10),
            staffIds: record.staffIds || '',
            staffName: record.staffName || '',
            staffNumber: record.staffNumber || '',
            approveName: record.approveName || '',
            approveTimeStr: record.approveTimeStr || '',
            processDtos: record.processDtos || [],
            rightGenre: record.rightGenre,
            rightTime: record.rightTime,
          } as CreateLeaveRecordDto;
        });

        // Sync to local database using bulk create
        const result = await this.leaveRecordsService.bulkCreate({ rows: leaveRecordRecords });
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

    console.log(`[CRON] Leave Records sync completed. Total records synced: ${totalSynced}`);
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

    const url = `${baseUrl}/getLeaveRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=1&limit=${pageLimit}`;
    this.logger.log(`🔗 Calling API URL: ${url}`);
    await this.syncLeaveRecordData();
  }
}

