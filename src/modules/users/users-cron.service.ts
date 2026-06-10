import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { UsersService } from "./users.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import { RedisLockService } from "../redis/redis-lock.service";
import { YunattThrottleService } from "../redis/yunatt-throttle.service";
import {
  YunattLoggerService,
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";

interface YunattUserApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: { total: number; rows: YunattUserRecord[] };
}
interface YunattUserRecord {
  id: number;
  enrollId: string;
  staffNumber: string;
  name: string;
  idNumber: string;
  icCard: string;
  mobile: string;
  punchPwd: string;
  departmentId: number;
  staffTypeId: string;
  staffType: string;
  staffDate: string;
  staffDateStr: string;
  staffStatus: number;
  sex: string;
  stationId: string;
  station: string;
  address: string;
  degreeId: string;
  degree: string;
  email: string;
  phone: string;
  appLogin: boolean;
  punch: boolean;
  senior: boolean;
  admin: boolean;
  superAdmin: boolean;
  adminRemark: string;
  leave: boolean;
  leaveType: string;
  leaveDate: string;
  leaveDateStr: string;
  leaveReason: string;
  photo: string;
  customerId: number;
  remark: string;
}

@Injectable()
export class UsersCronService {
  private readonly logger = new Logger(UsersCronService.name);
  private readonly MODULE = "USERS";

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    private readonly yunattLogger: YunattLoggerService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  // @Cron('0 4 * * * *', { name: 'sync-users' }) // Disabled — manual sync only
  async syncUserData() {
    // Distributed lock — prevents overlapping runs across instances
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) return;

    // ── getUser Yunatt API disabled ──────────────────────────────────────────
    // The getUser endpoint is no longer used. Users are managed directly in our
    // system and do not need to be synced from Yunatt.
    this.logger.log("[CRON] Users sync skipped — getUser API is disabled.");
    await this.redisLock.releaseLock(this.MODULE);
    return;
    // ────────────────────────────────────────────────────────────────────────

    // const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    // const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || '';
    // const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '';
    // const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    // if (!apiToken || !customerId) {
    //   this.logger.warn('No Yunatt API credentials configured — skipping user sync.');
    //   await this.redisLock.releaseLock(this.MODULE);
    //   return;
    // }

    // const now = new Date();
    // const pad = (n: number) => String(n).padStart(2, '0');
    // const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    // let pageNum = 1, totalSynced = 0, hasMore = true;

    // try {
    //   while (hasMore) {
    //     try {
    //       const url = `${baseUrl}/getUser?apiToken=${apiToken}&cusId=${customerId}&startDate=${currentDate}&endDate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
    //       const pageStartTime = Date.now();
    //       await this.yunattThrottle.acquireSlot(`users:page${pageNum}`);
    //       const response = await firstValueFrom(this.httpService.get<YunattUserApiResponse>(url));
    //       const pageEndTime = Date.now();
    //       await this.yunattLogger.log({
    //         module: this.MODULE, shelterId: undefined, userId: undefined,
    //         url, startTime: new Date(pageStartTime), endTime: new Date(pageEndTime),
    //         durationMs: pageEndTime - pageStartTime,
    //         status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE',
    //         statusCode: response.data.result,
    //         recordsCount: response.data.data?.rows?.length || 0,
    //         errorMessage: response.data.result !== 200 ? response.data.msg : undefined,
    //         requestPayload: parseRequestPayload(url),
    //         responseBody: trimResponseBody(response.data),
    //         metadata: { pageNum, limit: pageLimit },
    //       });

    //       if (response.data.result !== 200) {
    //         if (response.data.errCode === 400005) {
    //           await this.yunattThrottle.applyRateLimitBackoff(60000);
    //           throw new Error('Rate limit error: Too many requests.');
    //         }
    //         throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
    //       }

    //       if (!response.data.data?.rows?.length) { hasMore = false; break; }

    //       const userRecords: CreateUserDto[] = response.data.data.rows.map(r => ({
    //         id: r.id, enrollId: r.enrollId || '', staffNumber: r.staffNumber || '',
    //         name: r.name, idNumber: r.idNumber || '', icCard: r.icCard || '',
    //         mobile: r.mobile || '', punchPwd: r.punchPwd || '',
    //         departmentId: r.departmentId, staffTypeId: r.staffTypeId || '',
    //         staffType: r.staffType || '', staffDate: r.staffDate || '',
    //         staffDateStr: r.staffDateStr || '', staffStatus: r.staffStatus,
    //         sex: r.sex || '', stationId: r.stationId || '', station: r.station || '',
    //         address: r.address || '', degreeId: r.degreeId || '', degree: r.degree || '',
    //         email: r.email || '', phone: r.phone || '', appLogin: r.appLogin,
    //         punch: r.punch, senior: r.senior, admin: r.admin, superAdmin: r.superAdmin,
    //         adminRemark: r.adminRemark || '', leave: r.leave, leaveType: r.leaveType || '',
    //         leaveDate: r.leaveDate || '', leaveDateStr: r.leaveDateStr || '',
    //         leaveReason: r.leaveReason || '', photo: r.photo || '',
    //         customerId: r.customerId, remark: r.remark || '',
    //       } as CreateUserDto));

    //       const result = await this.usersService.bulkCreate({ rows: userRecords });
    //       totalSynced += result.results.created + result.results.updated;

    //       // Record successful sync timestamp in Redis
    //       await this.redisLock.recordSyncTimestamp(this.MODULE).catch(() => {});

    //       const total = response.data.data.total;
    //       if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= total) hasMore = false;
    //       else pageNum++;

    //     } catch (error) {
    //       if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
    //       if (error.code === 'ECONNABORTED') await new Promise(r => setTimeout(r, 10000));
    //       throw new Error(`Network error: ${error.message}`);
    //     }
    //   }
    //   this.logger.log(`[CRON] User sync completed. Total: ${totalSynced}`);
    // } finally {
    //   await this.redisLock.releaseLock(this.MODULE);
    // }
  }

  private async syncUserDataForShelter(
    apiToken: string,
    customerId: string,
    shelterId: string,
    userId?: string,
  ) {
    // ── getUser Yunatt API disabled ──────────────────────────────────────────
    // The getUser endpoint is no longer used.
    this.logger.log(
      `[CRON] Shelter-scoped user sync skipped for ${shelterId} — getUser API is disabled.`,
    );
    return;
    // ────────────────────────────────────────────────────────────────────────

    // const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    // const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);
    // const now = new Date();
    // const pad = (n: number) => String(n).padStart(2, '0');
    // const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    // let pageNum = 1, totalSynced = 0, hasMore = true;
    // while (hasMore) {
    //   try {
    //     const url = `${baseUrl}/getUser?apiToken=${apiToken}&cusId=${customerId}&startDate=${currentDate}&endDate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
    //     const pageStartTime = Date.now();
    //     await this.yunattThrottle.acquireSlot(`users:${shelterId}:page${pageNum}`);
    //     const response = await firstValueFrom(this.httpService.get<YunattUserApiResponse>(url));
    //     const pageEndTime = Date.now();
    //     await this.yunattLogger.log({
    //       module: this.MODULE, shelterId, userId,
    //       url, startTime: new Date(pageStartTime), endTime: new Date(pageEndTime),
    //       durationMs: pageEndTime - pageStartTime,
    //       status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE',
    //       statusCode: response.data.result,
    //       recordsCount: response.data.data?.rows?.length || 0,
    //       errorMessage: response.data.result !== 200 ? response.data.msg : undefined,
    //       requestPayload: parseRequestPayload(url),
    //       responseBody: trimResponseBody(response.data),
    //       metadata: { pageNum, limit: pageLimit },
    //     });
    //     if (response.data.result !== 200) {
    //       if (response.data.errCode === 400005) { await this.yunattThrottle.applyRateLimitBackoff(60000); throw new Error('Rate limit error: Too many requests.'); }
    //       throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
    //     }
    //     if (!response.data.data?.rows?.length) { hasMore = false; break; }
    //     const userRecords: CreateUserDto[] = response.data.data.rows.map(r => ({
    //       id: r.id, enrollId: r.enrollId || '', staffNumber: r.staffNumber || '',
    //       name: r.name, idNumber: r.idNumber || '', icCard: r.icCard || '',
    //       mobile: r.mobile || '', punchPwd: r.punchPwd || '',
    //       departmentId: r.departmentId, staffTypeId: r.staffTypeId || '',
    //       staffType: r.staffType || '', staffDate: r.staffDate || '',
    //       staffDateStr: r.staffDateStr || '', staffStatus: r.staffStatus,
    //       sex: r.sex || '', stationId: r.stationId || '', station: r.station || '',
    //       address: r.address || '', degreeId: r.degreeId || '', degree: r.degree || '',
    //       email: r.email || '', phone: r.phone || '', appLogin: r.appLogin,
    //       punch: r.punch, senior: r.senior, admin: r.admin, superAdmin: r.superAdmin,
    //       adminRemark: r.adminRemark || '', leave: r.leave, leaveType: r.leaveType || '',
    //       leaveDate: r.leaveDate || '', leaveDateStr: r.leaveDateStr || '',
    //       leaveReason: r.leaveReason || '', photo: r.photo || '',
    //       customerId: r.customerId, remark: r.remark || '',
    //     } as CreateUserDto));
    //     const result = await this.usersService.bulkCreate({ rows: userRecords });
    //     totalSynced += result.results.created + result.results.updated;
    //     await this.redisLock.recordSyncTimestamp(this.MODULE, shelterId).catch(() => {});
    //     const total = response.data.data.total;
    //     if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= total) hasMore = false;
    //     else pageNum++;
    //   } catch (error) {
    //     if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
    //     if (error.code === 'ECONNABORTED') await new Promise(r => setTimeout(r, 10000));
    //     throw new Error(`Network error: ${error.message}`);
    //   }
    // }
    // this.logger.log(`[CRON] Shelter-scoped user sync completed for ${shelterId}. Total: ${totalSynced}`);
  }

  async triggerSync(shelterId?: string, userId?: string) {
    if (!shelterId) {
      // Admin full-sync: delegate to cron method which handles its own lock
      await this.syncUserData();
      return;
    }
    // Facility-scoped: acquire lock, run for one shelter, release
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) {
      this.logger.warn(
        `[Manual] Users sync already running — skipping manual trigger.`,
      );
      return;
    }
    try {
      const shelter = await this.shelterRepo.findOneBy({
        id: shelterId,
        isActive: true,
        isDeleted: false,
      } as any);
      if (!shelter || !shelter.token || !shelter.customerId) {
        this.logger.warn(
          `triggerSync: shelter ${shelterId} not found or missing credentials — skipping.`,
        );
        return;
      }
      await this.syncUserDataForShelter(
        shelter.token,
        shelter.customerId,
        shelterId,
        userId,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }
}
