import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';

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

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly departmentsService: DepartmentsService,
        @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
        @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    ) { }

    // Cron job removed - use manual sync only
    // @Cron('*/11 * * * *')
    // async handleCron() {
    //     try {
    //         await this.syncDepartmentData();
    //     } catch (error) {
    //         this.logger.error(`Error syncing department data: ${error.message}`, error.stack);
    //     }
    // }

    async syncDepartmentData() {
        const startTime = Date.now();
        this.logger.log(`Starting department sync at ${new Date().toISOString()}`);

        // Get all active shelters with token and customerId
        const shelters = await this.shelterModel.find({
            isActive: true,
            isDeleted: false,
            $and: [
                { token: { $exists: true, $ne: null } },
                { token: { $ne: '' } },
                { customerId: { $exists: true, $ne: null } },
                { customerId: { $ne: '' } }
            ]
        }).exec();

        if (shelters.length === 0) {
            this.logger.warn('No active shelters with token and customerId found. Using fallback config values.');
            // Fallback to config values if no shelters found
            await this.syncDepartmentDataForShelter(null, null);
            return;
        }

        this.logger.log(`Found ${shelters.length} active shelter(s) with API credentials. Syncing for each shelter...`);

        // Sync data for each shelter
        let totalSyncedAllShelters = 0;
        for (const shelter of shelters) {
            try {
                this.logger.log(`\n=== Syncing departments for shelter: ${shelter.name} (${shelter.code}) ===`);
                const shelterSynced = await this.syncDepartmentDataForShelter(shelter.token || null, shelter.customerId || null, shelter._id.toString());
                totalSyncedAllShelters += shelterSynced;
                this.logger.log(`Completed sync for shelter ${shelter.name}: ${shelterSynced} records`);
            } catch (error) {
                this.logger.error(`Error syncing departments for shelter ${shelter.name} (${shelter.code}): ${error.message}`);
                // Continue with next shelter even if one fails
            }
        }

        const totalTime = Date.now() - startTime;
        this.logger.log(`\n[CRON] Department sync completed for all shelters in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s). Total records synced: ${totalSyncedAllShelters}`);
        console.log(`[CRON] Department sync completed. Total records synced: ${totalSyncedAllShelters}`);
    }

    /**
     * Sync department data for a specific shelter using its token and customerId
     */
    private async syncDepartmentDataForShelter(apiToken: string | null, customerId: string | null, shelterId: string | null = null) {
        const startTime = Date.now();
        const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

        // Use shelter's token/customerId (dynamic) or fallback to config only if not provided
        const finalApiToken = apiToken || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        const finalCustomerId = customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

        // Log which source is being used
        if (apiToken && customerId) {
            this.logger.log(`Using DYNAMIC credentials from shelter: Token=${apiToken}, CustomerId=${customerId}`);
        } else {
            this.logger.warn(`Using FALLBACK config credentials: Token=${finalApiToken}, CustomerId=${finalCustomerId}`);
        }

        const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

        // Get current date in YYYY-MM-DD format
        const now = new Date();
        const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const startDate = currentDate;
        const endDate = currentDate;

        let pageNum = 1;
        let totalSynced = 0;
        let hasMore = true;

        while (hasMore) {
            const pageStartTime = Date.now();
            let url = '';

            try {
                // Build URL with query parameters using dynamic token and customerId
                url = `${baseUrl}/getDepartment?apiToken=${finalApiToken}&cusId=${finalCustomerId}&startDate=${startDate}&endDate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}`;
                this.logger.log(`API URL: ${url}`);
                this.logger.log(`Using API Token: ${finalApiToken}, Customer ID: ${finalCustomerId}`);

                const response = await firstValueFrom(
                    this.httpService.get<YunattDepartmentApiResponse>(url)
                );

                const pageEndTime = Date.now();
                const pageFetchTime = pageEndTime - pageStartTime;

                // Log success to DB
                await this.logSyncAttempt({
                    shelterId: shelterId ? new Types.ObjectId(shelterId) : undefined,
                    url,
                    startTime: new Date(pageStartTime),
                    endTime: new Date(pageEndTime),
                    durationMs: pageFetchTime,
                    status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE',
                    statusCode: response.data.result,
                    recordsCount: response.data.data?.length || 0,
                    errorMessage: response.data.result !== 200 ? response.data.msg : undefined,
                    metadata: { pageNum, limit: pageLimit, startDate, endDate }
                });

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

                if (!response.data.data || response.data.data.length === 0) {
                    hasMore = false;
                    break;
                }

                // Transform Yunatt records to department DTOs
                const departmentRecords: CreateDepartmentDto[] = response.data.data.map((record) => {
                    return {
                        id: record.id,
                        name: record.name,
                        code: record.code || '',
                        phone: record.phone || '',
                        createDate: record.createDate || '',
                        createDateStr: record.createDateStr || '',
                        remark: record.remark || '',
                        parentId: record.parentId ? (typeof record.parentId === 'string' ? parseInt(record.parentId, 10) : record.parentId) : undefined,
                        customerId: record.customerId,
                    } as CreateDepartmentDto;
                });

                // Sync to local database using bulk create
                const result = await this.departmentsService.bulkCreate({ rows: departmentRecords }, shelterId || undefined);
                totalSynced += result.results.created + result.results.updated;

                // Check if there are more pages
                if (response.data.data.length < pageLimit) {
                    hasMore = false;
                } else {
                    pageNum++;
                }

                // Add a small delay between requests to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));

            } catch (error) {
                const pageEndTime = Date.now();

                // Log failure to DB
                await this.logSyncAttempt({
                    shelterId: shelterId ? new Types.ObjectId(shelterId) : undefined,
                    url: url || `${baseUrl}/getDepartment`,
                    startTime: new Date(pageStartTime),
                    endTime: new Date(pageEndTime),
                    durationMs: pageEndTime - pageStartTime,
                    status: 'FAILURE',
                    errorMessage: error.message,
                    metadata: { pageNum, limit: pageLimit, startDate, endDate }
                });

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

        const totalTime = Date.now() - startTime;
        this.logger.log(`[CRON] Department sync completed in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s). Total records synced: ${totalSynced}`);
        return totalSynced;
    }

    private async logSyncAttempt(data: {
        shelterId?: Types.ObjectId;
        url: string;
        startTime: Date;
        endTime: Date;
        durationMs: number;
        status: 'SUCCESS' | 'FAILURE';
        statusCode?: number;
        recordsCount?: number;
        errorMessage?: string;
        metadata?: Record<string, any>;
    }) {
        try {
            await this.apiSyncLogModel.create({
                ...data,
                module: 'DEPARTMENTS'
            });
        } catch (logError) {
            this.logger.error(`Failed to save sync log: ${logError.message}`, logError.stack);
            // Don't throw - logging failure shouldn't stop the sync
        }
    }

    // Manual trigger method for testing
    async triggerSync() {
        this.logger.log('Manual sync triggered - will sync for all shelters with API credentials');
        await this.syncDepartmentData();
    }
}

