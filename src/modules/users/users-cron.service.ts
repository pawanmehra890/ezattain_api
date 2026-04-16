import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
interface YunattUserApiResponse {
    result: number;
    errCode: number;
    msg: string;
    data: {
        total: number;
        rows: YunattUserRecord[];
    };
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

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly usersService: UsersService,
    ) { }

    // Cron job removed - use manual sync only
    // @Cron('*/13 * * * *')
    // async handleCron() {
    //     try {
    //         await this.syncUserData();
    //     } catch (error) {
    //         this.logger.error(`Error syncing user data: ${error.message}`, error.stack);
    //     }
    // }

    async syncUserData() {
        // YUNATT_DISABLED: Yunatt BioMetric API calls temporarily disabled
        this.logger.warn('[YUNATT_DISABLED] User sync skipped — Yunatt API is temporarily disabled.');
        return;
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
                const url = `${baseUrl}/getUser?apiToken=${apiToken}&cusId=${customerId}&startDate=${startDate}&endDate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}`;

                const response = await firstValueFrom(
                    this.httpService.get<YunattUserApiResponse>(url)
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

                if (!response.data.data || !response.data.data.rows || response.data.data.rows.length === 0) {
                    hasMore = false;
                    break;
                }

                // Transform Yunatt records to user DTOs
                const userRecords: CreateUserDto[] = response.data.data.rows.map((record) => {
                    return {
                        id: record.id,
                        enrollId: record.enrollId || '',
                        staffNumber: record.staffNumber || '',
                        name: record.name,
                        idNumber: record.idNumber || '',
                        icCard: record.icCard || '',
                        mobile: record.mobile || '',
                        punchPwd: record.punchPwd || '',
                        departmentId: record.departmentId,
                        staffTypeId: record.staffTypeId || '',
                        staffType: record.staffType || '',
                        staffDate: record.staffDate || '',
                        staffDateStr: record.staffDateStr || '',
                        staffStatus: record.staffStatus,
                        sex: record.sex || '',
                        stationId: record.stationId || '',
                        station: record.station || '',
                        address: record.address || '',
                        degreeId: record.degreeId || '',
                        degree: record.degree || '',
                        email: record.email || '',
                        phone: record.phone || '',
                        appLogin: record.appLogin,
                        punch: record.punch,
                        senior: record.senior,
                        admin: record.admin,
                        superAdmin: record.superAdmin,
                        adminRemark: record.adminRemark || '',
                        leave: record.leave,
                        leaveType: record.leaveType || '',
                        leaveDate: record.leaveDate || '',
                        leaveDateStr: record.leaveDateStr || '',
                        leaveReason: record.leaveReason || '',
                        photo: record.photo || '',
                        customerId: record.customerId,
                        remark: record.remark || '',
                    } as CreateUserDto;
                });

                // Sync to local database using bulk create
                const result = await this.usersService.bulkCreate({ rows: userRecords });
                totalSynced += result.results.created + result.results.updated;

                // Check if there are more pages
                const totalRecords = response.data.data.total;
                const currentPageRecords = response.data.data.rows.length;

                if (currentPageRecords < pageLimit || (pageNum * pageLimit) >= totalRecords) {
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

        console.log(`[CRON] User sync completed. Total records synced: ${totalSynced}`);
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

        const url = `${baseUrl}/getUser?apiToken=${apiToken}&cusId=${customerId}&startDate=${startDate}&endDate=${endDate}&pageNum=1&limit=${pageLimit}`;
        this.logger.log(`🔗 Calling API URL: ${url}`);
        await this.syncUserData();
    }
}

