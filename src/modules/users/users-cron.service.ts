import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { RedisLockService } from '../redis/redis-lock.service';
import { YunattThrottleService } from '../redis/yunatt-throttle.service';

interface YunattUserApiResponse {
  result: number; errCode: number; msg: string;
  data: { total: number; rows: YunattUserRecord[] };
}
interface YunattUserRecord {
  id: number; enrollId: string; staffNumber: string; name: string;
  idNumber: string; icCard: string; mobile: string; punchPwd: string;
  departmentId: number; staffTypeId: string; staffType: string;
  staffDate: string; staffDateStr: string; staffStatus: number;
  sex: string; stationId: string; station: string; address: string;
  degreeId: string; degree: string; email: string; phone: string;
  appLogin: boolean; punch: boolean; senior: boolean; admin: boolean;
  superAdmin: boolean; adminRemark: string; leave: boolean;
  leaveType: string; leaveDate: string; leaveDateStr: string;
  leaveReason: string; photo: string; customerId: number; remark: string;
}

@Injectable()
export class UsersCronService {
  private readonly logger = new Logger(UsersCronService.name);
  private readonly MODULE = 'USERS';

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
  ) { }

  @Cron('0 4 * * * *', { name: 'sync-users' }) // Every hour at minute :04 (staggered)
  async syncUserData() {
    // Distributed lock — prevents overlapping runs across instances
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) return;

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || '';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    if (!apiToken || !customerId) {
      this.logger.warn('No Yunatt API credentials configured — skipping user sync.');
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let pageNum = 1, totalSynced = 0, hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getUser?apiToken=${apiToken}&cusId=${customerId}&startDate=${currentDate}&endDate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
          await this.yunattThrottle.acquireSlot(`users:page${pageNum}`);
          const response = await firstValueFrom(this.httpService.get<YunattUserApiResponse>(url));

          if (response.data.result !== 200) {
            if (response.data.errCode === 400005) {
              await this.yunattThrottle.applyRateLimitBackoff(30000);
              throw new Error('Rate limit error: Too many requests.');
            }
            throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
          }

          if (!response.data.data?.rows?.length) { hasMore = false; break; }

          const userRecords: CreateUserDto[] = response.data.data.rows.map(r => ({
            id: r.id, enrollId: r.enrollId || '', staffNumber: r.staffNumber || '',
            name: r.name, idNumber: r.idNumber || '', icCard: r.icCard || '',
            mobile: r.mobile || '', punchPwd: r.punchPwd || '',
            departmentId: r.departmentId, staffTypeId: r.staffTypeId || '',
            staffType: r.staffType || '', staffDate: r.staffDate || '',
            staffDateStr: r.staffDateStr || '', staffStatus: r.staffStatus,
            sex: r.sex || '', stationId: r.stationId || '', station: r.station || '',
            address: r.address || '', degreeId: r.degreeId || '', degree: r.degree || '',
            email: r.email || '', phone: r.phone || '', appLogin: r.appLogin,
            punch: r.punch, senior: r.senior, admin: r.admin, superAdmin: r.superAdmin,
            adminRemark: r.adminRemark || '', leave: r.leave, leaveType: r.leaveType || '',
            leaveDate: r.leaveDate || '', leaveDateStr: r.leaveDateStr || '',
            leaveReason: r.leaveReason || '', photo: r.photo || '',
            customerId: r.customerId, remark: r.remark || '',
          } as CreateUserDto));

          const result = await this.usersService.bulkCreate({ rows: userRecords });
          totalSynced += result.results.created + result.results.updated;

          // Record successful sync timestamp in Redis
          await this.redisLock.recordSyncTimestamp(this.MODULE).catch(() => {});

          const total = response.data.data.total;
          if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= total) hasMore = false;
          else pageNum++;

        } catch (error) {
          if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
          if (error.code === 'ECONNABORTED') await new Promise(r => setTimeout(r, 10000));
          throw new Error(`Network error: ${error.message}`);
        }
      }
      this.logger.log(`[CRON] User sync completed. Total: ${totalSynced}`);
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  async triggerSync() { await this.syncUserData(); }
}
