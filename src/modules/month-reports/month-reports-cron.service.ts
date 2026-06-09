import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { MonthReportsService } from "./month-reports.service";
import { CreateMonthReportDto } from "./dto/create-month-report.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import { RedisLockService } from "../redis/redis-lock.service";
import { YunattThrottleService } from "../redis/yunatt-throttle.service";
import {
  YunattLoggerService,
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";

interface YunattMonthReportApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: { total: number; rows: YunattMonthReportRecord[] };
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
  private readonly MODULE = "MONTH_REPORTS";

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly monthReportsService: MonthReportsService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    private readonly yunattLogger: YunattLoggerService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  // @Cron('0 10 * * * *', { name: 'sync-month-reports' }) // Disabled — manual sync only
  async syncMonthReportData() {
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
        "No Yunatt API credentials configured — skipping month report sync.",
      );
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;

    try {
      while (hasMore) {
        try {
          const url = `${baseUrl}/getMonthReport?apiToken=${apiToken}&cusId=${customerId}&month=${currentMonth}&pageNum=${pageNum}&limit=${pageLimit}`;
          const pageStartTime = Date.now();
          await this.yunattThrottle.acquireSlot(`month-reports:page${pageNum}`);
          const response = await firstValueFrom(
            this.httpService.get<YunattMonthReportApiResponse>(url),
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

          const monthStr = currentMonth.replace(/-/g, "");
          const monthReportRecords: CreateMonthReportDto[] =
            response.data.data.rows.map(
              (record, index) =>
                ({
                  id: parseInt(
                    `${record.staffId}${monthStr.slice(-4)}${index}`,
                    10,
                  ),
                  staffId: record.staffId,
                  staffName: record.staffName || "",
                  staffNumber: record.staffNumber || "",
                  departmentName: record.departmentName || "",
                  month: currentMonth,
                  totalShould: record.totalShould || 0,
                  totalOnTime: record.totalOnTime || 0,
                  totalLeave: record.totalLeave || 0,
                  totalLeaveHour: record.totalLeaveHour || 0,
                  totalAbsent: record.totalAbsent || 0,
                  totalAbsentHour: record.totalAbsentHour || 0,
                  totalLate: record.totalLate || 0,
                  totalLateMinute: record.totalLateMinute || 0,
                  totalWorkHour: record.totalWorkHour || 0,
                  totalOvertimeHour: record.totalOvertimeHour || 0,
                  customerId: parseInt(customerId, 10),
                  remark: "",
                }) as CreateMonthReportDto,
            );

          const result = await this.monthReportsService.bulkCreate({
            rows: monthReportRecords,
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
        `[CRON] Month report sync completed. Total: ${totalSynced}`,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  async triggerSync(shelterId?: string, userId?: string) {
    if (!shelterId) {
      await this.syncMonthReportData();
      return;
    }
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) {
      this.logger.warn(
        `[Manual] Month reports sync already running — skipping manual trigger.`,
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
      await this.syncMonthReportDataForShelter(
        shelter.token,
        shelter.customerId,
        shelterId,
        userId,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  private async syncMonthReportDataForShelter(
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
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;
    while (hasMore) {
      try {
        const url = `${baseUrl}/getMonthReport?apiToken=${apiToken}&cusId=${customerId}&month=${currentMonth}&pageNum=${pageNum}&limit=${pageLimit}`;
        const pageStartTime = Date.now();
        await this.yunattThrottle.acquireSlot(
          `month-reports:${shelterId}:page${pageNum}`,
        );
        const response = await firstValueFrom(
          this.httpService.get<YunattMonthReportApiResponse>(url),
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
        const monthStr = currentMonth.replace(/-/g, "");
        const monthReportRecords: CreateMonthReportDto[] =
          response.data.data.rows.map(
            (record, index) =>
              ({
                id: parseInt(
                  `${record.staffId}${monthStr.slice(-4)}${index}`,
                  10,
                ),
                staffId: record.staffId,
                staffName: record.staffName || "",
                staffNumber: record.staffNumber || "",
                departmentName: record.departmentName || "",
                month: currentMonth,
                totalShould: record.totalShould || 0,
                totalOnTime: record.totalOnTime || 0,
                totalLeave: record.totalLeave || 0,
                totalLeaveHour: record.totalLeaveHour || 0,
                totalAbsent: record.totalAbsent || 0,
                totalAbsentHour: record.totalAbsentHour || 0,
                totalLate: record.totalLate || 0,
                totalLateMinute: record.totalLateMinute || 0,
                totalWorkHour: record.totalWorkHour || 0,
                totalOvertimeHour: record.totalOvertimeHour || 0,
                customerId: parseInt(customerId, 10),
                remark: "",
              }) as CreateMonthReportDto,
          );
        const result = await this.monthReportsService.bulkCreate({
          rows: monthReportRecords,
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
      `[CRON] Shelter-scoped month report sync completed for ${shelterId}. Total: ${totalSynced}`,
    );
  }
}
