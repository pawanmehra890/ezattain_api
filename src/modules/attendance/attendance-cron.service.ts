import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';

interface YunattApiResponse {
    result: number;
    errCode: number;
    msg: string;
    data: {
        total: number;
        rows: YunattRecord[];
    };
}



interface YunattRecord {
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
export class AttendanceCronService {
    private readonly logger = new Logger(AttendanceCronService.name);

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly attendanceService: AttendanceService,
    ) { }

    @Cron('*/5 * * * *') // Every 5 minutes
    async handleCron() {
        try {
            await this.syncAttendanceData();
        } catch (error) {
            this.logger.error(`Error syncing attendance data: ${error.message}`, error.stack);
        }
    }

    async syncAttendanceData() {
        const startTime = Date.now();
        this.logger.log(`Starting attendance sync at ${new Date().toISOString()}`);

        const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
        const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
        const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

        // Get current date and next date (tomorrow) in YYYY-MM-DD format
        const now = new Date();
        const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        // Get next date (tomorrow)
        const nextDate = new Date(now);
        nextDate.setDate(nextDate.getDate() + 1);
        const endDate = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

        const startDate = currentDate; // Current date

        let pageNum = 1;
        let totalSynced = 0;
        let hasMore = true;

        while (hasMore) {
            try {
                const pageStartTime = Date.now();
                // Build URL with query parameters directly (using lowercase startdate and enddate, and queryPic=0)
                const url = `${baseUrl}/getCardRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}&queryPic=0`;

                this.logger.log(`Fetching page ${pageNum} from API...`);
                const response = await firstValueFrom(
                    this.httpService.get<YunattApiResponse>(url)
                );
                const pageFetchTime = Date.now() - pageStartTime;
                this.logger.log(`Page ${pageNum} fetched in ${pageFetchTime}ms. Result: ${response.data.result}, ErrCode: ${response.data.errCode}`);

                if (response.data.result !== 200) {
                    // Any error - wait 10 seconds then stop
                    if (response.data.errCode === 400005) {
                        this.logger.error(`Rate limit error (too many requests) detected. Waiting 10 seconds then stopping.`);
                    } else {
                        this.logger.error(`API error: ${response.data.msg} (errCode: ${response.data.errCode}). Waiting 10 seconds then stopping.`);
                    }
                    await new Promise(resolve => setTimeout(resolve, 10000));
                    break;
                }

                if (!response.data.data || !response.data.data.rows || response.data.data.rows.length === 0) {
                    this.logger.log(`No records found on page ${pageNum}. Total records in response: ${response.data.data?.total || 0}`);
                    hasMore = false;
                    break;
                }

                this.logger.log(`Processing ${response.data.data.rows.length} records from page ${pageNum}...`);

                // Transform Yunatt records to attendance DTOs
                const attendanceRecords: CreateAttendanceDto[] = response.data.data.rows.map((record) => {
                    // Generate a stable unique ID for each record (using staffId + startDate + endDate)
                    const dateRangeStr = `${startDate.replace(/-/g, '')}${endDate.replace(/-/g, '')}`;
                    const uniqueId = parseInt(`${record.staffId}${dateRangeStr}`, 10);

                    return {
                        id: uniqueId,
                        staffId: record.staffId,
                        staffNumber: record.staffNumber,
                        enrollId: record.staffId,
                        staffName: record.staffName,
                        deptName: record.departmentName,
                        remark: JSON.stringify({
                            totalShould: record.totalShould,
                            totalOnTime: record.totalOnTime,
                            totalLeave: record.totalLeave,
                            totalLeaveHour: record.totalLeaveHour,
                            totalHoliday: record.totalHoliday,
                            totalHolidayHour: record.totalHolidayHour,
                            totalVacation: record.totalVacation,
                            totalVacationHour: record.totalVacationHour,
                            totalAbsent: record.totalAbsent,
                            totalLate: record.totalLate,
                            totalLateMinute: record.totalLateMinute,
                            totalLv: record.totalLv,
                            totalLvMinute: record.totalLvMinute,
                            totalNormalOvertimeHour: record.totalNormalOvertimeHour,
                            totalWeekendOvertimeHour: record.totalWeekendOvertimeHour,
                            totalHolidayOvertimeHour: record.totalHolidayOvertimeHour,
                            totalTrip: record.totalTrip,
                            totalTripHour: record.totalTripHour,
                            totalAbsentHour: record.totalAbsentHour,
                            totalWorkHour: record.totalWorkHour,
                            totalOvertimeHour: record.totalOvertimeHour,
                            syncedAt: new Date().toISOString(),
                            date: currentDate,
                        }),
                        customerId: parseInt(customerId, 10),
                        arriveTimeStr: currentDate,
                    } as CreateAttendanceDto;
                });

                // Sync to local database using bulk create
                const dbStartTime = Date.now();
                const result = await this.attendanceService.bulkCreate({ rows: attendanceRecords });
                const dbTime = Date.now() - dbStartTime;
                totalSynced += result.results.created + result.results.updated;
                this.logger.log(`Page ${pageNum} saved to DB in ${dbTime}ms. Created: ${result.results.created}, Updated: ${result.results.updated}`);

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
                this.logger.error(`Error fetching page ${pageNum}: ${error.message}`, error.stack);
                hasMore = false;
            }
        }

        const totalTime = Date.now() - startTime;
        this.logger.log(`[CRON] Attendance sync completed in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s). Total records synced: ${totalSynced}`);
        console.log(`[CRON] Attendance sync completed. Total records synced: ${totalSynced}`);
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
        const nextDate = new Date(now);
        nextDate.setDate(nextDate.getDate() + 1);
        const endDate = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;
        const startDate = currentDate;

        const url = `${baseUrl}/getCardRecord?apiToken=${apiToken}&cusId=${customerId}&startdate=${startDate}&enddate=${endDate}&pageNum=1&limit=${pageLimit}&queryPic=0`;
        this.logger.log(`🔗 Calling API URL: ${url}`);
        await this.syncAttendanceData();
    }
}

