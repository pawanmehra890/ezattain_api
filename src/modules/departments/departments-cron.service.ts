import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';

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
        const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
        const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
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
            try {
                // Build URL with query parameters
                const url = `${baseUrl}/getDepartment?apiToken=${apiToken}&cusId=${customerId}&startDate=${startDate}&endDate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}`;

                const response = await firstValueFrom(
                    this.httpService.get<YunattDepartmentApiResponse>(url)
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
                const result = await this.departmentsService.bulkCreate({ rows: departmentRecords });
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

        console.log(`[CRON] Department sync completed. Total records synced: ${totalSynced}`);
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

        const url = `${baseUrl}/getDepartment?apiToken=${apiToken}&cusId=${customerId}&startDate=${startDate}&endDate=${endDate}&pageNum=1&limit=${pageLimit}`;
        this.logger.log(`🔗 Calling API URL: ${url}`);
        await this.syncDepartmentData();
    }
}

