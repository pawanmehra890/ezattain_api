import { Injectable, Logger } from "@nestjs/common";
import { HttpService } from "@nestjs/axios";
import { firstValueFrom } from "rxjs";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { AttendanceService } from "./attendance.service";
import { CreateAttendanceDto } from "./dto/create-attendance.dto";
import { Device } from "../devices/entities/device.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { RedisLockService } from "../redis/redis-lock.service";
import { YunattThrottleService } from "../redis/yunatt-throttle.service";
import {
  YunattLoggerService,
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";
import {
  SyncStateService,
  SYNC_TYPE_ATTENDANCE,
} from "../api-sync/sync-state.service";
import {
  DEFAULT_ATTENDANCE_TZ,
  wallClockInTimezoneToUtc,
  formatUtcDateTime,
} from "../../common/utils/timezone.utils";

interface YunattApiResponse {
  result: number;
  errCode: number;
  msg: string;
  data: { total: number; rows: YunattRecord[] };
}
interface YunattRecord {
  id?: number;
  staffId: number;
  staffNumber: string;
  enrollId?: string | number;
  staffName: string;
  type?: number;
  supplementId?: string | number;
  arriveTime?: string;
  arriveTimeStr?: string;
  series?: string;
  mode?: string | number;
  inout?: string | number;
  event?: string | number;
  checkpointId?: string;
  longitude?: string;
  latitude?: string;
  address?: string;
  remark?: string;
  customerId?: number;
  logimage?: string;
  temperature?: string | number;
  temperatureFah?: string;
  deptId?: number;
  deptName?: string;
  departmentName?: string;
}

@Injectable()
export class AttendanceCronService {
  private readonly logger = new Logger(AttendanceCronService.name);
  private readonly MODULE = "ATTENDANCE";

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly attendanceService: AttendanceService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    private readonly yunattLogger: YunattLoggerService,
    private readonly syncStateService: SyncStateService,
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(ApiSyncLog)
    private apiSyncLogRepo: Repository<ApiSyncLog>,
  ) {}

  // @Cron('0 */5 * * * *', { name: 'sync-attendance' }) // Disabled — manual sync only
  async syncAttendanceData() {
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) return;
    const startTime = Date.now();
    this.logger.log(`Starting attendance sync at ${new Date().toISOString()}`);

    const shelters = await this.shelterRepo
      .createQueryBuilder("s")
      .where("s.isActive = :a", { a: true })
      .andWhere("s.isDeleted = :d", { d: false })
      .andWhere("s.token IS NOT NULL AND s.token != :empty", { empty: "" })
      .andWhere("s.customerId IS NOT NULL AND s.customerId != :empty2", {
        empty2: "",
      })
      .getMany();

    if (shelters.length === 0) {
      this.logger.warn(
        "No active shelters with valid credentials — skipping attendance sync.",
      );
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    const allDevices = await this.deviceRepo.find();
    const seriesToShelter = new Map<string, string>(
      allDevices
        .filter((d) => d.series && d.shelterId)
        .map((d) => [d.series, d.shelterId]),
    );
    const seriesToMachine = new Map<string, string>(
      allDevices
        .filter((d) => d.series && d.machineType)
        .map((d) => [d.series, d.machineType as string]),
    );
    const deviceMaps = { seriesToShelter, seriesToMachine };

    let totalSyncedAllShelters = 0;
    try {
      for (const shelter of shelters) {
        console.log("shelter>>>>>>>>>>", shelter);
        try {
          const shelterSynced = await this.syncAttendanceDataForShelter(
            shelter.token || null,
            shelter.customerId || null,
            shelter.id,
            deviceMaps,
          );
          totalSyncedAllShelters += shelterSynced;
        } catch (error) {
          this.logger.error(
            `Error syncing shelter ${shelter.name}: ${error.message}`,
          );
        }
      }
      this.logger.log(
        `[CRON] Sync completed in ${Date.now() - startTime}ms. Total records: ${totalSyncedAllShelters}`,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  private async syncAttendanceDataForShelter(
    apiToken: string | null,
    customerId: string | null,
    shelterId?: string,
    deviceMaps?: {
      seriesToShelter: Map<string, string>;
      seriesToMachine: Map<string, string>;
    },
    startdate?: string,
    enddate?: string,
    userId?: string,
  ) {
    const seriesToShelterMap =
      deviceMaps?.seriesToShelter ?? new Map<string, string>();
    const shelterTimezoneMap = await this.buildShelterAttendanceTimezoneMap(
      shelterId,
      seriesToShelterMap,
    );

    const baseUrl =
      this.configService.get<string>("YUNATT_BASE_URL") ||
      "https://global.yunatt.com/api/v2";
    const finalApiToken =
      apiToken || this.configService.get<string>("YUNATT_API_TOKEN") || "";
    const finalCustomerId =
      customerId || this.configService.get<string>("YUNATT_CUSTOMER_ID") || "";
    const pageLimit = parseInt(
      this.configService.get<string>("YUNATT_PAGE_LIMIT") || "1000",
      10,
    );

    const now = new Date();
    const currentDate = startdate
      ? this.syncStateService.formatApiDate(startdate)
      : this.syncStateService.formatDate(now);
    const currentDateTime = `${currentDate} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    const nextD = new Date(now);
    nextD.setDate(nextD.getDate() + 1);
    const endDate = enddate
      ? this.syncStateService.formatApiDate(enddate)
      : this.syncStateService.formatDate(nextD);

    // Acquire the global Yunatt throttle slot ONCE before pagination begins.
    // The 2-min gap applies between separate sync calls, not between pages of the same call.
    //await this.yunattThrottle.acquireSlot(`attendance:${shelterId}`);

    let pageNum = 1,
      totalSynced = 0,
      hasMore = true;

    while (hasMore) {
      const pageStartTime = Date.now();
      let url = "";
      try {
        url = `${baseUrl}/getCardRecord?apiToken=${finalApiToken}&cusId=${finalCustomerId}&startdate=${currentDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}&queryPic=0`;
        console.log("-----------------", url);
        const response = await firstValueFrom(
          this.httpService.get<YunattApiResponse>(url),
        );
        console.log("---------------", response.data);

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
          metadata: {
            pageNum,
            limit: pageLimit,
            startdate: currentDate,
            enddate: endDate,
          },
        });

        if (response.data.result !== 200) {
          if (response.data.errCode === 400005) {
            this.logger.warn(
              `[CRON] rate limit hit (errCode 400005) — applying global backoff 60s`,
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

        const attendanceRecords: CreateAttendanceDto[] =
          response.data.data.rows.map((record) => {
            const recordId =
              record.id || parseInt(`${record.staffId}${Date.now()}`, 10);
            const series = record.series?.trim() || undefined;
            // Resolve shelterId: prefer device map (series → shelter), fall back to the shelter being synced
            const recShelterId =
              (series ? seriesToShelterMap.get(series) : undefined) ??
              shelterId;
            const enrollIdValue =
              record.enrollId !== undefined &&
              record.enrollId !== null &&
              record.enrollId !== ""
                ? typeof record.enrollId === "string"
                  ? parseInt(record.enrollId, 10) || record.staffId
                  : record.enrollId
                : record.staffId;
            const toNum = (v: any, d = 0) =>
              typeof v === "string" ? parseInt(v, 10) || d : (v ?? d);

            const sourceArriveTime =
              record.arriveTimeStr || record.arriveTime || currentDateTime;
            const recordTz = recShelterId
              ? (shelterTimezoneMap.get(recShelterId) ?? DEFAULT_ATTENDANCE_TZ)
              : DEFAULT_ATTENDANCE_TZ;
            const arriveUtc = wallClockInTimezoneToUtc(
              sourceArriveTime,
              recordTz,
            );
            const arriveTimeStrValue = formatUtcDateTime(arriveUtc);
            const arriveTimeTimestamp = arriveUtc.getTime();

            return {
              id: recordId,
              staffId: record.staffId,
              staffNumber: record.staffNumber,
              enrollId: enrollIdValue,
              staffName: record.staffName,
              type: toNum(record.type),
              supplementId:
                record.supplementId !== undefined &&
                record.supplementId !== null &&
                record.supplementId !== ""
                  ? String(record.supplementId)
                  : undefined,
              arriveTime: arriveTimeTimestamp,
              arriveTimeStr: arriveTimeStrValue,
              series,
              mode: toNum(record.mode, 1),
              inout: toNum(record.inout),
              event: toNum(record.event),
              checkpointId: record.checkpointId?.trim() || undefined,
              longitude: record.longitude?.trim() || undefined,
              latitude: record.latitude?.trim() || undefined,
              address: record.address?.trim() || undefined,
              remark: record.remark?.trim() || undefined,
              customerId: record.customerId || parseInt(finalCustomerId, 10),
              logimage: record.logimage?.trim() || undefined,
              temperature:
                typeof record.temperature === "string"
                  ? parseFloat(record.temperature) || 0
                  : (record.temperature ?? 0),
              temperatureFah: record.temperatureFah?.trim() || undefined,
              deptId: record.deptId || undefined,
              deptName:
                (record.deptName || record.departmentName)?.trim() || undefined,
              shelterId: recShelterId,
            } as CreateAttendanceDto;
          });

        const result = await this.attendanceService.bulkCreate(
          { rows: attendanceRecords },
          deviceMaps,
        );
        totalSynced += result.results.created + result.results.updated;

        await this.redisLock
          .recordSyncTimestamp(this.MODULE, shelterId)
          .catch(() => {});

        const totalRecords = response.data.data.total;
        this.logger.log(
          `[Attendance] Page ${pageNum}: got ${response.data.data.rows.length} rows, total declared: ${totalRecords}, synced so far: ${totalSynced}`,
        );
        // Last page = returned fewer rows than the limit OR fetched >= total declared by Yunatt.
        const fetchedSoFar = pageNum * pageLimit;
        if (
          response.data.data.rows.length < pageLimit ||
          fetchedSoFar >= totalRecords
        ) {
          hasMore = false;
          this.logger.log(
            `[Attendance] Pagination complete — ${totalSynced} records saved (${totalRecords} total declared by Yunatt)`,
          );
        } else {
          pageNum++;
        }
      } catch (error) {
        await this.yunattLogger.log({
          module: this.MODULE,
          shelterId,
          userId,
          url:
            url ||
            `${this.configService.get<string>("YUNATT_BASE_URL") || "https://global.yunatt.com/api/v2"}/getCardRecord`,
          startTime: new Date(pageStartTime),
          endTime: new Date(),
          durationMs: Date.now() - pageStartTime,
          status: "FAILURE",
          errorMessage: error.message,
          requestPayload: url ? parseRequestPayload(url) : undefined,
        });
        if (error.message?.includes("API error")) throw error;
        if (
          error.message?.includes("rate limit") ||
          error.code === "ECONNABORTED"
        ) {
          await new Promise((r) => setTimeout(r, 10000));
        }
        throw new Error(`Network error: ${error.message}`);
      }
    }
    return totalSynced;
  }

  private async buildShelterAttendanceTimezoneMap(
    shelterId?: string,
    seriesToShelterMap?: Map<string, string>,
  ): Promise<Map<string, string>> {
    const ids = new Set<string>();
    if (shelterId) ids.add(shelterId);
    seriesToShelterMap?.forEach((sid) => {
      if (sid) ids.add(sid);
    });
    const map = new Map<string, string>();
    if (ids.size === 0) return map;
    const shelters = await this.shelterRepo.find({
      where: { id: In([...ids]) },
      select: ["id", "attendanceTimezone"],
    });
    for (const s of shelters) {
      map.set(s.id, s.attendanceTimezone || DEFAULT_ATTENDANCE_TZ);
    }
    return map;
  }

  async triggerSync(
    shelterId?: string,
    startdate?: string,
    enddate?: string,
    userId?: string,
  ) {
    // const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    // if (!locked) {
    //   this.logger.warn(`[Manual] Attendance sync already running — skipping manual trigger.`);
    //   return;
    // }

    const syncEndTime = new Date();
    let resolvedStartdate = startdate;
    let resolvedEnddate = enddate;
    if (!resolvedStartdate || !resolvedEnddate) {
      const range =
        await this.syncStateService.resolveSyncRange(SYNC_TYPE_ATTENDANCE);
      const hadPreviousSync =
        !!(await this.syncStateService.getLastSyncTime(SYNC_TYPE_ATTENDANCE));
      resolvedStartdate = resolvedStartdate ?? range.startdate;
      resolvedEnddate = resolvedEnddate ?? range.enddate;
      this.logger.log(
        `[Manual] Attendance sync range: ${resolvedStartdate} → ${resolvedEnddate}` +
          (hadPreviousSync
            ? ` (from last sync)`
            : ` (first sync — default 24h window)`),
      );
    }
    resolvedStartdate = this.syncStateService.formatApiDate(resolvedStartdate);
    resolvedEnddate = this.syncStateService.formatApiDate(resolvedEnddate);

    try {
      if (shelterId) {
        const shelter = await this.shelterRepo.findOneBy({
          id: shelterId,
          isActive: true,
          isDeleted: false,
        });
        if (!shelter || !shelter.token || !shelter.customerId) {
          this.logger.warn(
            `triggerSync: shelter ${shelterId} not found or missing credentials — skipping.`,
          );
          return;
        }

        const allDevices = await this.deviceRepo.find();
        const seriesToShelter = new Map<string, string>(
          allDevices
            .filter((d) => d.series && d.shelterId)
            .map((d) => [d.series, d.shelterId]),
        );
        const seriesToMachine = new Map<string, string>(
          allDevices
            .filter((d) => d.series && d.machineType)
            .map((d) => [d.series, d.machineType as string]),
        );

        console.log("Shelter ID>>>>>>>>>>", shelter.customerId);
        await this.syncAttendanceDataForShelter(
          shelter.token || null,
          shelter.customerId || null,
          shelter.id,
          { seriesToShelter, seriesToMachine },
          resolvedStartdate,
          resolvedEnddate,
          userId,
        );
      } else {
        const shelters = await this.shelterRepo
          .createQueryBuilder("s")
          .where("s.isActive = :a", { a: true })
          .andWhere("s.isDeleted = :d", { d: false })
          .andWhere("s.token IS NOT NULL AND s.token != :empty", { empty: "" })
          .andWhere("s.customerId IS NOT NULL AND s.customerId != :empty2", {
            empty2: "",
          })
          .getMany();
        const allDevices = await this.deviceRepo.find();
        const seriesToShelter = new Map<string, string>(
          allDevices
            .filter((d) => d.series && d.shelterId)
            .map((d) => [d.series, d.shelterId]),
        );
        const seriesToMachine = new Map<string, string>(
          allDevices
            .filter((d) => d.series && d.machineType)
            .map((d) => [d.series, d.machineType as string]),
        );
        for (const shelter of shelters) {
          try {
            await this.syncAttendanceDataForShelter(
              shelter.token || null,
              shelter.customerId || null,
              shelter.id,
              { seriesToShelter, seriesToMachine },
              resolvedStartdate,
              resolvedEnddate,
              userId,
            );
          } catch (error) {
            this.logger.error(
              `Error syncing shelter ${shelter.name}: ${error.message}`,
            );
          }
        }
      }

      await this.syncStateService.setLastSyncTime(
        SYNC_TYPE_ATTENDANCE,
        syncEndTime,
      );
      this.logger.log(
        `[Manual] Attendance last sync time updated to ${syncEndTime.toISOString()}`,
      );
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }
}
