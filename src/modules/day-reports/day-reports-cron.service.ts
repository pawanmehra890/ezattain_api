import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DayReportsService } from "./day-reports.service";
import { CreateDayReportDto } from "./dto/create-day-report.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import { RedisLockService } from "../redis/redis-lock.service";
import { YunattThrottleService } from "../redis/yunatt-throttle.service";
import {
  YunattLoggerService,
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";

interface YunattDayReportApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: { total: number; rows: YunattDayReportRecord[] };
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
  private readonly MODULE = "DAY_REPORTS";

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly dayReportsService: DayReportsService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    private readonly yunattLogger: YunattLoggerService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  // @Cron('0 8,23,38,53 * * * *', { name: 'sync-day-reports' }) // Disabled — manual sync only
  async syncDayReportData() {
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
        "No Yunatt API credentials configured — skipping day report sync.",
      );
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    const now = new Date();
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getDayReport?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
          const pageStartTime = Date.now();
          await this.yunattThrottle.acquireSlot(`day-reports:page${pageNum}`);
          const response = await firstValueFrom(
            this.httpService.get<YunattDayReportApiResponse>(url),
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

          const dayReportRecords: CreateDayReportDto[] =
            response.data.data.rows.map((record, index) => {
              const dayStr = (record.day || currentDate).replace(/-/g, "");
              const staffNum = record.staffNumber || `${index}`;
              const uniqueId =
                record.id ||
                parseInt(
                  `${staffNum.replace(/\D/g, "").slice(-6)}${dayStr.slice(-4)}`,
                  10,
                ) ||
                Date.now() + index;
              return {
                id: uniqueId,
                staffId: record.staffId,
                staffName: record.staffName || "",
                staffNumber: record.staffNumber || "",
                departmentId: record.departmentId,
                departmentName: record.departmentName || "",
                date: record.day || "",
                dateStr: record.day || currentDate,
                totalShould: record.should || 0,
                totalOnTime: record.ontime || 0,
                totalLeave: record.leave || 0,
                totalLeaveHour: record.leaveHour || 0,
                totalAbsent: record.absent || 0,
                totalAbsentHour: record.absentHour || 0,
                totalLate: record.late || 0,
                totalLateMinute: record.lateMinute || 0,
                totalWorkHour: record.workHour || 0,
                customerId: record.customerId || parseInt(customerId, 10),
                remark: record.remark || "",
              } as CreateDayReportDto;
            });

          const result = await this.dayReportsService.bulkCreate({
            rows: dayReportRecords,
          });
          totalSynced += result.results.created + result.results.updated;

          // Record successful sync timestamp in Redis
          await this.redisLock.recordSyncTimestamp(this.MODULE).catch(() => {});

          const totalRecords = response.data.data.total;
          if (
            response.data.data.rows.length < pageLimit ||
            pageNum * pageLimit >= totalRecords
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
        `[CRON] Day report sync completed. Total: ${totalSynced}`,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  async triggerSync(shelterId?: string, userId?: string) {
    if (!shelterId) {
      await this.syncDayReportData();
      return;
    }
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) {
      this.logger.warn(
        `[Manual] Day reports sync already running — skipping manual trigger.`,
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
      await this.syncDayReportDataForShelter(
        shelter.token,
        shelter.customerId,
        shelterId,
        userId,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  private async syncDayReportDataForShelter(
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
    const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;
    while (hasMore) {
      try {
        const url = `${baseUrl}/getDayReport?apiToken=${apiToken}&cusId=${customerId}&startdate=${currentDate}&enddate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;
        const pageStartTime = Date.now();
        await this.yunattThrottle.acquireSlot(
          `day-reports:${shelterId}:page${pageNum}`,
        );
        const response = await firstValueFrom(
          this.httpService.get<YunattDayReportApiResponse>(url),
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
            this.logger.warn(
              `[CRON] Yunatt rate limit hit — applying backoff 60s`,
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
        const dayReportRecords: CreateDayReportDto[] =
          response.data.data.rows.map((record, index) => {
            const dayStr = (record.day || currentDate).replace(/-/g, "");
            const staffNum = record.staffNumber || `${index}`;
            const uniqueId =
              record.id ||
              parseInt(
                `${staffNum.replace(/\D/g, "").slice(-6)}${dayStr.slice(-4)}`,
                10,
              ) ||
              Date.now() + index;
            return {
              id: uniqueId,
              staffId: record.staffId,
              staffName: record.staffName || "",
              staffNumber: record.staffNumber || "",
              departmentId: record.departmentId,
              departmentName: record.departmentName || "",
              date: record.day || "",
              dateStr: record.day || currentDate,
              totalShould: record.should || 0,
              totalOnTime: record.ontime || 0,
              totalLeave: record.leave || 0,
              totalLeaveHour: record.leaveHour || 0,
              totalAbsent: record.absent || 0,
              totalAbsentHour: record.absentHour || 0,
              totalLate: record.late || 0,
              totalLateMinute: record.lateMinute || 0,
              totalWorkHour: record.workHour || 0,
              customerId: record.customerId || parseInt(customerId, 10),
              remark: record.remark || "",
            } as CreateDayReportDto;
          });
        const result = await this.dayReportsService.bulkCreate({
          rows: dayReportRecords,
        });
        totalSynced += result.results.created + result.results.updated;
        await this.redisLock
          .recordSyncTimestamp(this.MODULE, shelterId)
          .catch(() => {});
        const totalRecords = response.data.data.total;
        if (
          response.data.data.rows.length < pageLimit ||
          pageNum * pageLimit >= totalRecords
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
      `[CRON] Shelter-scoped day report sync completed for ${shelterId}. Total: ${totalSynced}`,
    );
  }
}
