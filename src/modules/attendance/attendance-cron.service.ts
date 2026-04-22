import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { Device } from '../devices/entities/device.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { RedisLockService } from '../redis/redis-lock.service';
import { YunattThrottleService } from '../redis/yunatt-throttle.service';

interface YunattApiResponse {
  result: number; errCode: number; msg: string;
  data: { total: number; rows: YunattRecord[] };
}
interface YunattRecord {
  id?: number; staffId: number; staffNumber: string; enrollId?: string | number;
  staffName: string; type?: number; supplementId?: string | number;
  arriveTime?: string; arriveTimeStr?: string; series?: string;
  mode?: string | number; inout?: string | number; event?: string | number;
  checkpointId?: string; longitude?: string; latitude?: string; address?: string;
  remark?: string; customerId?: number; logimage?: string;
  temperature?: string | number; temperatureFah?: string;
  deptId?: number; deptName?: string; departmentName?: string;
}

@Injectable()
export class AttendanceCronService {
  private readonly logger = new Logger(AttendanceCronService.name);
  private readonly MODULE = 'ATTENDANCE';

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly attendanceService: AttendanceService,
    private readonly redisLock: RedisLockService,
    private readonly yunattThrottle: YunattThrottleService,
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(ApiSyncLog) private apiSyncLogRepo: Repository<ApiSyncLog>,
  ) { }

  // @Cron('0 */5 * * * *', { name: 'sync-attendance' }) // Disabled — manual sync only
  async syncAttendanceData() {
    // Distributed lock — prevents overlapping runs across instances
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) return;
    const startTime = Date.now();
    this.logger.log(`Starting attendance sync at ${new Date().toISOString()}`);

    const shelters = await this.shelterRepo.createQueryBuilder('s')
      .where('s.isActive = :a', { a: true })
      .andWhere('s.isDeleted = :d', { d: false })
      .andWhere('s.token IS NOT NULL AND s.token != :empty', { empty: '' })
      .andWhere('s.customerId IS NOT NULL AND s.customerId != :empty2', { empty2: '' })
      .getMany();

    if (shelters.length === 0) {
      this.logger.warn('No active shelters with valid credentials — skipping attendance sync.');
      await this.redisLock.releaseLock(this.MODULE);
      return;
    }

    // Load ALL devices once before looping shelters (avoids per-page DB hits inside bulkCreate)
    const allDevices = await this.deviceRepo.find();
    const seriesToShelter = new Map<string, string>(
      allDevices.filter(d => d.series && d.shelterId).map(d => [d.series, d.shelterId as string])
    );
    const seriesToMachine = new Map<string, string>(
      allDevices.filter(d => d.series && d.machineType).map(d => [d.series, d.machineType as string])
    );
    const deviceMaps = { seriesToShelter, seriesToMachine };

    let totalSyncedAllShelters = 0;
    try {
      for (const shelter of shelters) {
        try {
          const shelterSynced = await this.syncAttendanceDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id, deviceMaps);
          totalSyncedAllShelters += shelterSynced;
        } catch (error) {
          this.logger.error(`Error syncing shelter ${shelter.name}: ${error.message}`);
        }
      }
      this.logger.log(`[CRON] Sync completed in ${Date.now() - startTime}ms. Total records: ${totalSyncedAllShelters}`);
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }

  private async syncAttendanceDataForShelter(
    apiToken: string | null,
    customerId: string | null,
    shelterId?: string,
    deviceMaps?: { seriesToShelter: Map<string, string>; seriesToMachine: Map<string, string> },
  ) {
    const startTime = Date.now();
    // Use pre-built maps if passed; otherwise build locally (e.g. when called standalone)
    const seriesToShelterMap = deviceMaps?.seriesToShelter ?? new Map<string, string>();

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const finalApiToken = apiToken || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const finalCustomerId = customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const currentDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const currentDateTime = `${currentDate} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const nextD = new Date(now); nextD.setDate(nextD.getDate() + 1);
    const endDate = `${nextD.getFullYear()}-${pad(nextD.getMonth() + 1)}-${pad(nextD.getDate())}`;

    let pageNum = 1, totalSynced = 0, hasMore = true;

    while (hasMore) {
      const pageStartTime = Date.now();
      let url = '';
      try {
        url = `${baseUrl}/getCardRecord?apiToken=${finalApiToken}&cusId=${finalCustomerId}&startdate=${currentDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}&queryPic=0`;
        // Throttle — enforce global min gap between all Yunatt API calls
        await this.yunattThrottle.acquireSlot(`attendance:${shelterId}:page${pageNum}`);
        const response = await firstValueFrom(this.httpService.get<YunattApiResponse>(url));
        const pageEndTime = Date.now();

        await this.logSync({ shelterId, url, startTime: new Date(pageStartTime), endTime: new Date(pageEndTime), durationMs: pageEndTime - pageStartTime, status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE', statusCode: response.data.result, recordsCount: response.data.data?.rows?.length || 0, errorMessage: response.data.result !== 200 ? response.data.msg : undefined });

        if (response.data.result !== 200) {
          if (response.data.errCode === 400005) {
            this.logger.warn(`[CRON] Yunatt rate limit hit (errCode 400005) — applying global backoff 60s`);
            await this.yunattThrottle.applyRateLimitBackoff(60000);
          } else {
            await new Promise(r => setTimeout(r, 10000));
          }
          throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
        }

        if (!response.data.data?.rows?.length) { hasMore = false; break; }

        const attendanceRecords: CreateAttendanceDto[] = response.data.data.rows.map(record => {
          const recordId = record.id || parseInt(`${record.staffId}${Date.now()}`, 10);
          const series = record.series?.trim() || undefined;
          const recShelterId = series ? seriesToShelterMap.get(series) : undefined;
          let enrollIdValue = record.enrollId !== undefined && record.enrollId !== null && record.enrollId !== '' ? (typeof record.enrollId === 'string' ? parseInt(record.enrollId, 10) || record.staffId : record.enrollId as number) : record.staffId;
          const toNum = (v: any, d = 0) => typeof v === 'string' ? (parseInt(v, 10) || d) : (v ?? d);

          let arriveTimeStrValue = record.arriveTimeStr || record.arriveTime || currentDateTime;
          let arriveTimeTimestamp: number | undefined;
          try {
            const dateStr = arriveTimeStrValue.trim();
            let dateObj = new Date(dateStr.replace(' ', 'T'));
            if (isNaN(dateObj.getTime())) {
              const parts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
              if (parts) dateObj = new Date(+parts[1], +parts[2] - 1, +parts[3], +parts[4], +parts[5], +parts[6]);
              else dateObj = new Date();
            }
            arriveTimeTimestamp = dateObj.getTime();
          } catch { arriveTimeTimestamp = Date.now(); }

          return {
            id: recordId, staffId: record.staffId, staffNumber: record.staffNumber, enrollId: enrollIdValue,
            staffName: record.staffName, type: toNum(record.type), supplementId: record.supplementId !== undefined && record.supplementId !== null ? String(record.supplementId) : undefined,
            arriveTime: arriveTimeTimestamp, arriveTimeStr: arriveTimeStrValue, series,
            mode: toNum(record.mode, 1), inout: toNum(record.inout), event: toNum(record.event),
            checkpointId: record.checkpointId || undefined, longitude: record.longitude || undefined,
            latitude: record.latitude || undefined, address: record.address || undefined, remark: record.remark || undefined,
            customerId: record.customerId || parseInt(finalCustomerId, 10), logimage: record.logimage || undefined,
            temperature: typeof record.temperature === 'string' ? parseFloat(record.temperature) || 0 : (record.temperature ?? 0),
            temperatureFah: record.temperatureFah || undefined, deptId: record.deptId || undefined,
            deptName: record.deptName || record.departmentName || undefined, shelterId: recShelterId,
          } as CreateAttendanceDto;
        });

        // Pass pre-built device maps — avoids redundant deviceRepo.find() per page inside bulkCreate
        const result = await this.attendanceService.bulkCreate({ rows: attendanceRecords }, deviceMaps);
        totalSynced += result.results.created + result.results.updated;

        // Record successful sync timestamp in Redis (used for rate-limit cache)
        await this.redisLock.recordSyncTimestamp(this.MODULE, shelterId).catch(() => {});

        const totalRecords = response.data.data.total;
        if (response.data.data.rows.length < pageLimit || (pageNum * pageLimit) >= totalRecords) hasMore = false;
        else pageNum++;
        // No fixed sleep — only delay on rate-limit (errCode 400005) handled in catch below
      } catch (error) {
        await this.logSync({ shelterId, url: url || `${baseUrl}/getCardRecord`, startTime: new Date(pageStartTime), endTime: new Date(), durationMs: Date.now() - pageStartTime, status: 'FAILURE', errorMessage: error.message });
        if (error.message?.includes('API error')) throw error;
        // Only delay on rate-limit or network errors, not on every failure
        if (error.message?.includes('rate limit') || error.code === 'ECONNABORTED') {
          await new Promise(r => setTimeout(r, 10000));
        }
        throw new Error(`Network error: ${error.message}`);
      }
    }
    return totalSynced;
  }

  private async logSync(data: { shelterId?: string; url: string; startTime: Date; endTime: Date; durationMs: number; status: 'SUCCESS' | 'FAILURE'; statusCode?: number; recordsCount?: number; errorMessage?: string }) {
    try { await this.apiSyncLogRepo.save(this.apiSyncLogRepo.create({ ...data, module: 'ATTENDANCE' })); }
    catch (e) { this.logger.error(`Failed to save sync log: ${e.message}`); }
  }

  async triggerSync(shelterId?: string) {
    // Acquire the same distributed lock used by the cron so a manual trigger
    // never runs concurrently with a scheduled sync.
    const locked = await this.redisLock.acquireLock(this.MODULE, 600);
    if (!locked) {
      this.logger.warn(`[Manual] Attendance sync already running — skipping manual trigger.`);
      return;
    }
    try {
      if (shelterId) {
        const shelter = await this.shelterRepo.findOneBy({ id: shelterId, isActive: true, isDeleted: false });
        if (!shelter || !shelter.token || !shelter.customerId) {
          this.logger.warn(`triggerSync: shelter ${shelterId} not found or missing credentials — skipping.`);
          return;
        }
        const allDevices = await this.deviceRepo.find();
        const seriesToShelter = new Map<string, string>(
          allDevices.filter(d => d.series && d.shelterId).map(d => [d.series, d.shelterId as string])
        );
        const seriesToMachine = new Map<string, string>(
          allDevices.filter(d => d.series && d.machineType).map(d => [d.series, d.machineType as string])
        );
        await this.syncAttendanceDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id, { seriesToShelter, seriesToMachine });
      } else {
        // Admin: run full sync (cron body minus lock acquisition, which we already hold)
        const shelters = await this.shelterRepo.createQueryBuilder('s')
          .where('s.isActive = :a', { a: true })
          .andWhere('s.isDeleted = :d', { d: false })
          .andWhere('s.token IS NOT NULL AND s.token != :empty', { empty: '' })
          .andWhere('s.customerId IS NOT NULL AND s.customerId != :empty2', { empty2: '' })
          .getMany();
        const allDevices = await this.deviceRepo.find();
        const seriesToShelter = new Map<string, string>(
          allDevices.filter(d => d.series && d.shelterId).map(d => [d.series, d.shelterId as string])
        );
        const seriesToMachine = new Map<string, string>(
          allDevices.filter(d => d.series && d.machineType).map(d => [d.series, d.machineType as string])
        );
        for (const shelter of shelters) {
          try {
            await this.syncAttendanceDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id, { seriesToShelter, seriesToMachine });
          } catch (error) {
            this.logger.error(`Error syncing shelter ${shelter.name}: ${error.message}`);
          }
        }
      }
    } finally {
      await this.redisLock.releaseLock(this.MODULE);
    }
  }
}
