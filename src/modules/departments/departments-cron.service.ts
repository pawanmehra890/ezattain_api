import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { Shelter } from '../shelters/entities/shelter.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { RedisLockService } from '../redis/redis-lock.service';
import { YunattThrottleService } from '../redis/yunatt-throttle.service';
import { YunattLoggerService, parseRequestPayload, trimResponseBody } from '../../common/services/yunatt-logger.service';

interface YunattDepartmentApiResponse {
    result: number;
    errCode: number;
    msg: string;
    data: YunattDepartmentRecord[];
}

interface YunattDepartmentRecord {
    id: number;
    name: string;
    code: string;
    phone: string;
    createDate: string;
    createDateStr: string;
    remark: string;
    parentId: number | string;
    customerId: number;
}

@Injectable()
export class DepartmentCronService {
    private readonly logger = new Logger(DepartmentCronService.name);
    private readonly MODULE = 'DEPARTMENTS';

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly departmentsService: DepartmentsService,
        private readonly redisLock: RedisLockService,
        private readonly yunattThrottle: YunattThrottleService,
        @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
        private readonly yunattLogger: YunattLoggerService,
    ) { }

    // @Cron('0 2,32 * * * *', { name: 'sync-departments' }) // Disabled — manual sync only
    async syncDepartmentData() {
        // Distributed lock — prevents overlapping runs across instances
        const locked = await this.redisLock.acquireLock(this.MODULE, 600);
        if (!locked) return;
        const startTime = Date.now();
        this.logger.log(`Starting department sync at ${new Date().toISOString()}`);

        const shelters = await this.shelterRepo
            .createQueryBuilder('s')
            .where('s.isActive = :active', { active: true })
            .andWhere('s.isDeleted = :deleted', { deleted: false })
            .andWhere('s.token IS NOT NULL')
            .andWhere("s.token != ''")
            .andWhere('s.customerId IS NOT NULL')
            .andWhere("s.customerId != ''")
            .getMany();

        if (shelters.length === 0) {
            this.logger.warn('No active shelters with valid credentials — skipping department sync.');
            await this.redisLock.releaseLock(this.MODULE);
            return;
        }

        this.logger.log(`Found ${shelters.length} active shelter(s) with API credentials.`);

        let totalSyncedAllShelters = 0;
        try {
            for (const shelter of shelters) {
                try {
                    this.logger.log(`Syncing departments for shelter: ${shelter.name} (${shelter.code})`);
                    this.logger.log(shelter.token || null, shelter.customerId || null, shelter.id.toString());
                    const shelterSynced = await this.syncDepartmentDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id.toString(), undefined);
                    totalSyncedAllShelters += shelterSynced;
                } catch (error) {
                    this.logger.error(`Error syncing departments for shelter ${shelter.name}: ${error.message}`);
                }
            }
            this.logger.log(`[CRON] Department sync completed in ${Date.now() - startTime}ms. Total: ${totalSyncedAllShelters}`);
        } finally {
            await this.redisLock.releaseLock(this.MODULE);
        }
    }

    private async syncDepartmentDataForShelter(apiToken: string | null, customerId: string | null, shelterId: string | null = null, userId?: string) {
        const startTime = Date.now();
        const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
        const finalApiToken = apiToken || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        const finalCustomerId = customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
        const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);
        
        const now = new Date();
        const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        let pageNum = 1;
        let totalSynced = 0;
        let hasMore = true;
        const syncedNames: string[] = [];

        while (hasMore) {
            const pageStartTime = Date.now();
            let url = '';
            try {
                this.logger.log(finalApiToken, finalCustomerId, shelterId);
                url = `${baseUrl}/getDepartment?apiToken=${finalApiToken}&cusId=${finalCustomerId}&startDate=${currentDate}&endDate=${currentDate}&pageNum=${pageNum}&limit=${pageLimit}`;

                console.log('url>>>>', url)


                // Throttle — enforce global min gap between all Yunatt API calls
               // await this.yunattThrottle.acquireSlot(`departments:${shelterId}:page${pageNum}`);
                const response = await firstValueFrom(this.httpService.get<YunattDepartmentApiResponse>(url));
                this.logger.log(response.data);
                const pageEndTime = Date.now();

                await this.yunattLogger.log({
                    module: this.MODULE, shelterId: shelterId || undefined, userId,
                    url, startTime: new Date(pageStartTime), endTime: new Date(pageEndTime),
                    durationMs: pageEndTime - pageStartTime,
                    status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE',
                    statusCode: response.data.result,
                    recordsCount: response.data.data?.length || 0,
                    errorMessage: response.data.result !== 200 ? response.data.msg : undefined,
                    requestPayload: parseRequestPayload(url),
                    responseBody: trimResponseBody(response.data),
                    metadata: { pageNum, limit: pageLimit, startDate: currentDate, endDate: currentDate },
                });

                if (response.data.result !== 200) {
                    if (response.data.errCode === 400005) {
                        this.logger.warn(`[CRON] Yunatt rate limit hit (errCode 400005) — applying global backoff 60s`);
                        await this.yunattThrottle.applyRateLimitBackoff(60000);
                    } else {
                        await new Promise(resolve => setTimeout(resolve, 10000));
                    }
                    throw new Error(`API error: ${response.data.msg} (errCode: ${response.data.errCode})`);
                }

                this.logger.log(response.data.data);
                this.logger.log(response.data.data.length);
                this.logger.log(!response.data.data || response.data.data.length === 0);

                if (!response.data.data || response.data.data.length === 0) { hasMore = false; break; }

                const departmentRecords: CreateDepartmentDto[] = response.data.data.map((record) => ({
                    id: record.id,
                    name: record.name,
                    code: record.code || '',
                    phone: record.phone || '',
                    createDate: record.createDate || '',
                    createDateStr: record.createDateStr || '',
                    remark: record.remark || '',
                    parentId: record.parentId ? (typeof record.parentId === 'string' ? parseInt(record.parentId, 10) : record.parentId) : undefined,
                    customerId: record.customerId,
                } as CreateDepartmentDto));

                syncedNames.push(...departmentRecords.map((r) => r.name).filter(Boolean));

                const result = await this.departmentsService.bulkCreate({ rows: departmentRecords }, shelterId || undefined);
                this.logger.log('Sync result (delete by name+shelterId, then insert): ', result);
                totalSynced += result.results.created + result.results.updated;

                // Record successful sync timestamp in Redis
                await this.redisLock.recordSyncTimestamp(this.MODULE, shelterId || undefined).catch(() => { });

                if (response.data.data.length < pageLimit) { hasMore = false; } else { pageNum++; }
                // No fixed sleep — rate-limit backoff only in catch

            } catch (error) {
                const pageEndTime = Date.now();
                await this.yunattLogger.log({
                    module: this.MODULE, shelterId: shelterId || undefined, userId,
                    url: url || `${baseUrl}/getDepartment`,
                    startTime: new Date(pageStartTime), endTime: new Date(pageEndTime),
                    durationMs: pageEndTime - pageStartTime, status: 'FAILURE',
                    errorMessage: error.message,
                    requestPayload: url ? parseRequestPayload(url) : undefined,
                    metadata: { pageNum, limit: pageLimit },
                });
                if (error.message?.includes('Rate limit') || error.message?.includes('API error')) throw error;
                if (error.message?.includes('rate limit') || error.code === 'ECONNABORTED') {
                    await new Promise(resolve => setTimeout(resolve, 10000));
                }
                throw new Error(`Network error: ${error.message || 'Failed to connect to the API server'}`);
            }
        }

        if (shelterId && syncedNames.length > 0) {
            const removedPending = await this.departmentsService.removePendingDepartmentsByNames(shelterId, syncedNames);
            if (removedPending > 0) {
                this.logger.log(`Removed ${removedPending} pending department request(s) for shelter ${shelterId} after sync`);
            }
        }

        this.logger.log(`[CRON] Department sync completed in ${Date.now() - startTime}ms. Total records synced: ${totalSynced}`);
        return totalSynced;
    }


    async triggerSync(shelterId?: string, userId?: string) {
        const locked = await this.redisLock.acquireLock(this.MODULE, 600);
        if (!locked) {
            this.logger.warn(`[Manual] Departments sync already running — skipping manual trigger.`);
            return;
        }
        try {
            if (shelterId) {
                const shelter = await this.shelterRepo.findOneBy({ id: shelterId, isActive: true, isDeleted: false } as any);
                if (!shelter || !shelter.token || !shelter.customerId) {
                    this.logger.warn(`triggerSync: shelter ${shelterId} not found or missing credentials — skipping.`);
                    return;
                }
                await this.syncDepartmentDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id.toString(), userId);
            } else {
                const shelters = await this.shelterRepo.createQueryBuilder('s')
                    .where('s.isActive = :active', { active: true })
                    .andWhere('s.isDeleted = :deleted', { deleted: false })
                    .andWhere('s.token IS NOT NULL').andWhere("s.token != ''")
                    .andWhere('s.customerId IS NOT NULL').andWhere("s.customerId != ''")
                    .getMany();
                for (const shelter of shelters) {
                    try {
                        await this.syncDepartmentDataForShelter(shelter.token || null, shelter.customerId || null, shelter.id.toString(), userId);
                    } catch (error) {
                        this.logger.error(`Error syncing departments for shelter ${shelter.name}: ${error.message}`);
                    }
                }
            }
        } finally {
            await this.redisLock.releaseLock(this.MODULE);
        }
    }
}