import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { LeaveRecordsService } from "./leave-records.service";
import { CreateLeaveRecordDto } from "./dto/create-leave-record.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import { RedisLockService } from "../redis/redis-lock.service";
import { YunattThrottleService } from "../redis/yunatt-throttle.service";
import {
  YunattLoggerService,
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";

interface YunattLeaveRecordApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: { total: number; rows: YunattLeaveRecordRecord[] };
}
interface YunattLeaveRecordRecord {
  id?: number;
  staffId?: number;
  typeName?: string;
  startTimeStr?: string;
  endTimeStr?: string;
  day?: number;
  reason?: string;
  remark?: string;
  passed?: number;
  customerId?: number;
  staffName?: string;
  staffNumber?: string;
}

@Injectable()
export class LeaveRecordsCronService {
  private readonly logger = new Logger(LeaveRecordsCronService.name);
  private readonly MODULE = "LEAVE_RECORDS";

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly leaveRecordsService: LeaveRecordsService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    private readonly yunattLogger: YunattLoggerService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  // @Cron('0 6,36 * * * *', { name: 'sync-leave-records' }) // Disabled — manual sync only
  async syncLeaveRecordData() {
    // Distributed lock — prevents overlapping runs across instances
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) return;

    const baseUrl =
      this.configService.get<string>("YUNATT_BASE_URL") ||
      "https://global.yunatt.com/api/v2";
    const apiToken = this.configService.get<string>("YUNATT_API_TOKEN") || "";
    const customerId =
      this.configService.get<string>("YUNATT_CUSTOMER_ID") || "";
    const pageLimit = parseInt(
      this.configService.get<string>("YUNATT_PAGE_LIMIT") || "50",
      10,
    );

    if (!apiToken || !customerId) {
      this.logger.warn(
        "No Yunatt API credentials configured — skipping leave record sync.",
      );
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getLeaveRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
          const pageStartTime = Date.now();
          await this.yunattThrottle.acquireSlot(`leave-records:page${pageNum}`);
          const response = await firstValueFrom(
            this.httpService.get<YunattLeaveRecordApiResponse>(url),
          );
          const pageEndTime = Date.now();
          await this.yunattLogger.log({
            module: this.MODULE,
            shelterId: undefined,
            userId: undefined,
            url,
            startTime: new Date(pageStartTime),
            endTime: new Date(pageEndTime),
            durationMs: pageEndTime - pageStartTime,
            status: response.data.result === 200 ? "SUCCESS" : "FAILURE",
            statusCode: response.data.result,
            recordsCount: response.data.data?.rows?.length || 0,
            errorMessage:
              response.data.result !== 200 ? response.data.msg : undefined,
            requestPayload: parseRequestPayload(url),
            responseBody: trimResponseBody(response.data),
            metadata: { pageNum, limit: pageLimit },
          });

          if (response.data.result !== 200) {
            if (response.data.errCode === 400005) {
              this.logger.warn(
                `[CRON] Yunatt rate limit hit (errCode 400005) — applying global backoff 60s`,
              );
              await this.yunattThrottle.applyRateLimitBackoff(60000);
            } else {
              await new Promise((r) => setTimeout(r, 10000));
            }
            throw new Error(
              `API error: ${response.data.msg} (errCode: ${response.data.errCode})`,
            );
          }

          if (!response.data.data?.rows?.length) {
            hasMore = false;
            break;
          }

          const records: CreateLeaveRecordDto[] = response.data.data.rows.map(
            (r, i) =>
              ({
                id: r.id || Date.now() + i,
                staffId: r.staffId,
                staffName: r.staffName || "",
                staffNumber: r.staffNumber || "",
                typeName: r.typeName || "",
                startTimeStr: r.startTimeStr || "",
                endTimeStr: r.endTimeStr || "",
                days: r.day || 0,
                reason: r.reason || "",
                remark: r.remark || "",
                passed: r.passed ?? 0,
                customerId: r.customerId || parseInt(customerId, 10),
              }) as CreateLeaveRecordDto,
          );

          const result = await this.leaveRecordsService.bulkCreate({
            rows: records,
          });
          totalSynced += result.results.created + result.results.updated;

          // Record successful sync timestamp in Redis
          await this.redisLock.recordSyncTimestamp(this.MODULE).catch(() => {});

          const total = response.data.data.total;
          if (
            response.data.data.rows.length < pageLimit ||
            pageNum * pageLimit >= total
          )
            hasMore = false;
          else pageNum++;
        } catch (error) {
          if (
            error.message?.includes("Rate limit") ||
            error.message?.includes("API error")
          )
            throw error;
          if (error.code === "ECONNABORTED")
            await new Promise((r) => setTimeout(r, 10000));
          throw new Error(`Network error: ${error.message}`);
        }
      }
      this.logger.log(
        `[CRON] Leave record sync completed. Total: ${totalSynced}`,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  async triggerSync(shelterId?: string, userId?: string) {
    if (!shelterId) {
      await this.syncLeaveRecordData();
      return;
    }
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) {
      this.logger.warn(
        `[Manual] Leave records sync already running — skipping manual trigger.`,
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
      await this.syncLeaveRecordDataForShelter(
        shelter.token,
        shelter.customerId,
        shelterId,
        userId,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  private async syncLeaveRecordDataForShelter(
    apiToken: string,
    customerId: string,
    shelterId: string,
    userId?: string,
  ) {
    const baseUrl =
      this.configService.get<string>("YUNATT_BASE_URL") ||
      "https://global.yunatt.com/api/v2";
    const pageLimit = parseInt(
      this.configService.get<string>("YUNATT_PAGE_LIMIT") || "50",
      10,
    );
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;
    while (hasMore) {
      try {
        const url = `${baseUrl}/getLeaveRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
        const pageStartTime = Date.now();
        await this.yunattThrottle.acquireSlot(
          `leave-records:${shelterId}:page${pageNum}`,
        );
        const response = await firstValueFrom(
          this.httpService.get<YunattLeaveRecordApiResponse>(url),
        );
        const pageEndTime = Date.now();
        await this.yunattLogger.log({
          module: this.MODULE,
          shelterId,
          userId,
          url,
          startTime: new Date(pageStartTime),
          endTime: new Date(pageEndTime),
          durationMs: pageEndTime - pageStartTime,
          status: response.data.result === 200 ? "SUCCESS" : "FAILURE",
          statusCode: response.data.result,
          recordsCount: response.data.data?.rows?.length || 0,
          errorMessage:
            response.data.result !== 200 ? response.data.msg : undefined,
          requestPayload: parseRequestPayload(url),
          responseBody: trimResponseBody(response.data),
          metadata: { pageNum, limit: pageLimit },
        });
        if (response.data.result !== 200) {
          if (response.data.errCode === 400005) {
            this.logger.warn(`[CRON] Yunatt rate limit — backoff 60s`);
            await this.yunattThrottle.applyRateLimitBackoff(60000);
          } else {
            await new Promise((r) => setTimeout(r, 10000));
          }
          throw new Error(
            `API error: ${response.data.msg} (errCode: ${response.data.errCode})`,
          );
        }
        if (!response.data.data?.rows?.length) {
          hasMore = false;
          break;
        }
        const records: CreateLeaveRecordDto[] = response.data.data.rows.map(
          (r, i) =>
            ({
              id: r.id || Date.now() + i,
              staffId: r.staffId,
              staffName: r.staffName || "",
              staffNumber: r.staffNumber || "",
              typeName: r.typeName || "",
              startTimeStr: r.startTimeStr || "",
              endTimeStr: r.endTimeStr || "",
              days: r.day || 0,
              reason: r.reason || "",
              remark: r.remark || "",
              passed: r.passed ?? 0,
              customerId: r.customerId || parseInt(customerId, 10),
            }) as CreateLeaveRecordDto,
        );
        const result = await this.leaveRecordsService.bulkCreate({
          rows: records,
        });
        totalSynced += result.results.created + result.results.updated;
        await this.redisLock
          .recordSyncTimestamp(this.MODULE, shelterId)
          .catch(() => {});
        const total = response.data.data.total;
        if (
          response.data.data.rows.length < pageLimit ||
          pageNum * pageLimit >= total
        )
          hasMore = false;
        else pageNum++;
      } catch (error) {
        if (
          error.message?.includes("Rate limit") ||
          error.message?.includes("API error")
        )
          throw error;
        if (error.code === "ECONNABORTED")
          await new Promise((r) => setTimeout(r, 10000));
        throw new Error(`Network error: ${error.message}`);
      }
    }
    this.logger.log(
      `[CRON] Shelter-scoped leave record sync completed for ${shelterId}. Total: ${totalSynced}`,
    );
  }
}
