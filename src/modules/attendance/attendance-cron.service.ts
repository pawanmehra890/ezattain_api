import { Injectable, Logger } from '@nestjs/common';
// import { Cron } from '@nestjs/schedule'; // REMOVED: No longer using automatic cron
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AttendanceService } from './attendance.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { Device, DeviceDocument } from '../devices/entities/device.entity';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';
import { Types } from 'mongoose';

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
    // Legacy fields (may still be present in some responses)
    departmentName?: string;
    totalShould?: number;
    totalOnTime?: number;
    totalLeave?: number;
    totalLeaveHour?: number;
    totalHoliday?: number;
    totalHolidayHour?: number;
    totalVacation?: number;
    totalVacationHour?: number;
    totalAbsent?: number;
    totalLate?: number;
    totalLateMinute?: number;
    totalLv?: number;
    totalLvMinute?: number;
    totalNormalOvertimeHour?: number;
    totalWeekendOvertimeHour?: number;
    totalHolidayOvertimeHour?: number;
    totalTrip?: number;
    totalTripHour?: number;
    totalAbsentHour?: number;
    totalWorkHour?: number;
    totalOvertimeHour?: number;
}



@Injectable()
export class AttendanceCronService {
    private readonly logger = new Logger(AttendanceCronService.name);

    constructor(
        private readonly httpService: HttpService,
        private readonly configService: ConfigService,
        private readonly attendanceService: AttendanceService,
        @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
        @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
        @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    ) { }

    // REMOVED: Automatic cron job - attendance sync is now manual only via /sync-now endpoint
    // @Cron('*/5 * * * *') // Every 5 minutes
    // async handleCron() {
    //     try {
    //         await this.syncAttendanceData();
    //     } catch (error) {
    //         this.logger.error(`Error syncing attendance data: ${error.message}`, error.stack);
    //     }
    // }

    async syncAttendanceData() {
        const startTime = Date.now();
        this.logger.log(`Starting attendance sync at ${new Date().toISOString()}`);
        // Get all active facilities with token and customerId
        const facilities = await this.facilityModel.find({
            isActive: true,
            isDeleted: false,
            $and: [
                { token: { $exists: true, $ne: null } },
                { token: { $ne: '' } },
                { customerId: { $exists: true, $ne: null } },
                { customerId: { $ne: '' } }
            ]
        }).exec();

        if (facilities.length === 0) {
            this.logger.warn('No active facilities with token and customerId found. Using fallback config values.');
            // Fallback to config values if no facilities found
            await this.syncAttendanceDataForFacility(null, null);
            return;
        }

        this.logger.log(`Found ${facilities.length} active facility(s) with API credentials. Syncing for each facility...`);

        // Sync data for each facility
        let totalSyncedAllFacilities = 0;
        for (const facility of facilities) {
            try {
                this.logger.log(`\n=== Syncing attendance for facility: ${facility.name} (${facility.code}) ===`);
                const facilitySynced = await this.syncAttendanceDataForFacility(facility.token || null, facility.customerId || null, facility._id.toString());
                totalSyncedAllFacilities += facilitySynced;
                this.logger.log(`Completed sync for facility ${facility.name}: ${facilitySynced} records`);
            } catch (error) {
                this.logger.error(`Error syncing attendance for facility ${facility.name} (${facility.code}): ${error.message}`);
                // Continue with next facility even if one fails
            }
        }

        const totalTime = Date.now() - startTime;
        this.logger.log(`\n[CRON] Attendance sync completed for all facilities in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s). Total records synced: ${totalSyncedAllFacilities}`);
        console.log(`[CRON] Attendance sync completed. Total records synced: ${totalSyncedAllFacilities}`);
    }

    /**
     * Sync attendance data for a specific facility using its token and customerId
     */
    private async syncAttendanceDataForFacility(apiToken: string | null, customerId: string | null, facilityId?: string) {
        const startTime = Date.now();
        // Get all devices and create a map of series -> facilityId
        const devices = await this.deviceModel.find(facilityId ? { facilityId } : {}).exec();
        const seriesToFacilityMap = new Map<string, string>();
        devices.forEach(device => {
            if (device.series && device.facilityId) {
                // Store both original and trimmed versions for matching
                const trimmedSeries = device.series.trim();
                seriesToFacilityMap.set(device.series, device.facilityId.toString());
                if (trimmedSeries !== device.series) {
                    seriesToFacilityMap.set(trimmedSeries, device.facilityId.toString());
                }
            }
        });
        const deviceSeriesList = Array.from(seriesToFacilityMap.keys());
        this.logger.log(`Found ${seriesToFacilityMap.size} devices mapped to facilities. Series: ${deviceSeriesList.join(', ')}`);

        const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
        // Use facility's token/customerId or fallback to config
        const finalApiToken = apiToken || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        const finalCustomerId = customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
        const pageLimit = parseInt(this.configService.get<string>('YUNATT_PAGE_LIMIT') || '50', 10);

        // Get current date and next date (tomorrow) in YYYY-MM-DD format
        const now = new Date();
        const currentDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        // Get current datetime in YYYY-MM-DD HH:mm:ss format (for fallback)
        const currentDateTime = `${currentDate} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

        // Get next date (tomorrow)
        const nextDate = new Date(now);
        nextDate.setDate(nextDate.getDate() + 1);
        const endDate = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

        const startDate = currentDate; // Current date

        let pageNum = 1;
        let totalSynced = 0;
        let hasMore = true;

        while (hasMore) {
            const pageStartTime = Date.now();
            let url = '';

            try {
                // Build URL with query parameters using dynamic token and customerId
                url = `${baseUrl}/getCardRecord?apiToken=${finalApiToken}&cusId=${finalCustomerId}&startdate=${startDate}&enddate=${endDate}&pageNum=${pageNum}&limit=${pageLimit}&queryPic=0`;
                this.logger.log(`API URL: ${url}`);
                this.logger.log(`Using API Token: ${finalApiToken}, Customer ID: ${finalCustomerId}`);
                this.logger.log(`Fetching page ${pageNum} from API...`);

                const response = await firstValueFrom(
                    this.httpService.get<YunattApiResponse>(url)
                );
                const pageEndTime = Date.now();
                const pageFetchTime = pageEndTime - pageStartTime;
                this.logger.log(`Page ${pageNum} fetched in ${pageFetchTime}ms. Result: ${response.data.result}, ErrCode: ${response.data.errCode}`);

                // Log success to DB
                await this.logSyncAttempt({
                    facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
                    url,
                    startTime: new Date(pageStartTime),
                    endTime: new Date(pageEndTime),
                    durationMs: pageFetchTime,
                    status: response.data.result === 200 ? 'SUCCESS' : 'FAILURE',
                    statusCode: response.data.result,
                    recordsCount: response.data.data?.rows?.length || 0,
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

                if (!response.data.data || !response.data.data.rows || response.data.data.rows.length === 0) {
                    this.logger.log(`No records found on page ${pageNum}. Total records in response: ${response.data.data?.total || 0}`);
                    hasMore = false;
                    break;
                }

                this.logger.log(`Processing ${response.data.data.rows.length} records from page ${pageNum}...`);

                // Log series values from API for debugging
                const apiSeriesList = response.data.data.rows
                    .map(r => r.series)
                    .filter(s => s)
                    .slice(0, 5); // Show first 5 for debugging
                this.logger.log(`Sample series from API: ${apiSeriesList.join(', ')}`);

                // Transform Yunatt records to attendance DTOs
                // COMMENTED OUT: Series filtering - allowing all records for now
                // Only include records where series matches a device belonging to a facility
                const totalRecordsFromApi = response.data.data.rows.length;
                const attendanceRecords: CreateAttendanceDto[] = response.data.data.rows
                    // COMMENTED OUT: Series filtering - allowing all records for now
                    // .filter((record) => {
                    //     // Only sync records that have a series matching a device
                    //     const series = record.series && record.series.trim() !== '' ? record.series.trim() : null;
                    //     const matches = series && seriesToFacilityMap.has(series);
                    //     if (!matches && series) {
                    //         this.logger.warn(`Series "${series}" from API doesn't match any device`);
                    //     }
                    //     return matches;
                    // })
                    .map((record) => {
                        // Use the API's id if available, otherwise generate a unique ID
                        const recordId = record.id || parseInt(`${record.staffId}${Date.now()}`, 10);

                        // Get series and find matching facilityId
                        const series = record.series && record.series.trim() !== '' ? record.series.trim() : undefined;
                        const facilityId = series ? seriesToFacilityMap.get(series) : undefined;

                        // Handle enrollId - convert to number if it's a string
                        let enrollIdValue: number;
                        if (record.enrollId !== undefined && record.enrollId !== null && record.enrollId !== '') {
                            enrollIdValue = typeof record.enrollId === 'string' ? parseInt(record.enrollId, 10) || record.staffId : record.enrollId;
                        } else {
                            enrollIdValue = record.staffId; // Fallback to staffId
                        }

                        // Handle numeric fields that might come as strings
                        const typeValue = typeof record.type === 'string' ? parseInt(record.type, 10) || 0 : (record.type ?? 0);
                        const modeValue = typeof record.mode === 'string' ? parseInt(record.mode, 10) || 1 : (record.mode ?? 1);
                        const inoutValue = typeof record.inout === 'string' ? parseInt(record.inout, 10) || 0 : (record.inout ?? 0);
                        const eventValue = typeof record.event === 'string' ? parseInt(record.event, 10) || 0 : (record.event ?? 0);
                        const temperatureValue = typeof record.temperature === 'string' ? parseFloat(record.temperature) || 0 : (record.temperature ?? 0);

                        // Handle supplementId - convert to string if it's a number
                        const supplementIdValue = record.supplementId !== undefined && record.supplementId !== null
                            ? String(record.supplementId)
                            : undefined;

                        // Handle arriveTimeStr - use from API if available, otherwise use arriveTime, or fallback to current datetime
                        let arriveTimeStrValue: string;
                        if (record.arriveTimeStr) {
                            arriveTimeStrValue = record.arriveTimeStr;
                        } else if (record.arriveTime) {
                            // If arriveTime is provided, use it
                            arriveTimeStrValue = record.arriveTime;
                        } else {
                            // Last resort: use current datetime (not just date) to preserve time information
                            arriveTimeStrValue = currentDateTime;
                            this.logger.warn(`No arriveTimeStr or arriveTime for record ${recordId}, using current datetime: ${currentDateTime}`);
                        }

                        // Convert arriveTimeStr to Unix timestamp (milliseconds)
                        // Format: "YYYY-MM-DD HH:mm:ss" -> Unix timestamp (number)
                        let arriveTimeTimestamp: number | undefined;
                        try {
                            // Parse the string format "YYYY-MM-DD HH:mm:ss" to Date
                            // The format is: "2026-01-09 02:44:00"
                            const dateStr = arriveTimeStrValue.trim();

                            // Try parsing with space replaced by 'T' (ISO-like format)
                            const isoLikeStr = dateStr.replace(' ', 'T');
                            let dateObj = new Date(isoLikeStr);

                            // Validate the date is valid
                            if (isNaN(dateObj.getTime())) {
                                // If parsing failed, try manual parsing
                                const parts = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
                                if (parts) {
                                    const [, year, month, day, hour, minute, second] = parts;
                                    dateObj = new Date(
                                        parseInt(year, 10),
                                        parseInt(month, 10) - 1, // Month is 0-indexed
                                        parseInt(day, 10),
                                        parseInt(hour, 10),
                                        parseInt(minute, 10),
                                        parseInt(second, 10)
                                    );
                                } else {
                                    // Last resort: try direct parsing
                                    dateObj = new Date(dateStr);
                                    if (isNaN(dateObj.getTime())) {
                                        this.logger.warn(`Failed to parse arriveTimeStr "${arriveTimeStrValue}" for record ${recordId}, using current time`);
                                        dateObj = new Date();
                                    }
                                }
                            }

                            // Convert to Unix timestamp in milliseconds
                            arriveTimeTimestamp = dateObj.getTime();
                        } catch (error) {
                            this.logger.warn(`Error parsing arriveTimeStr "${arriveTimeStrValue}" for record ${recordId}: ${error.message}. Using current time.`);
                            arriveTimeTimestamp = Date.now();
                        }

                        return {
                            id: recordId,
                            staffId: record.staffId,
                            staffNumber: record.staffNumber,
                            enrollId: enrollIdValue,
                            staffName: record.staffName,
                            type: typeValue,
                            supplementId: supplementIdValue,
                            arriveTime: arriveTimeTimestamp, // Store as Unix timestamp (milliseconds)
                            arriveTimeStr: arriveTimeStrValue,
                            series: series,
                            mode: modeValue,
                            inout: inoutValue,
                            event: eventValue,
                            checkpointId: record.checkpointId || undefined,
                            longitude: record.longitude || undefined,
                            latitude: record.latitude || undefined,
                            address: record.address || undefined,
                            remark: record.remark || undefined,
                            customerId: record.customerId || parseInt(finalCustomerId, 10),
                            logimage: record.logimage || undefined,
                            temperature: temperatureValue,
                            temperatureFah: record.temperatureFah || undefined,
                            deptId: record.deptId || undefined,
                            deptName: record.deptName || record.departmentName || undefined,
                            facilityId: facilityId, // Set facilityId based on device series match
                        } as CreateAttendanceDto;
                    });

                const filteredCount = totalRecordsFromApi - attendanceRecords.length;
                if (filteredCount > 0) {
                    this.logger.log(`Filtered out ${filteredCount} records (no matching device series). Keeping ${attendanceRecords.length} records for sync.`);
                }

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
                const pageEndTime = Date.now();

                // Log failure to DB
                await this.logSyncAttempt({
                    facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
                    url: url || `${baseUrl}/getCardRecord`,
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
                    throw new Error('Request timeout: The API request took longer than 2 minutes');
                } else {
                    throw new Error(`Network error: ${error.message || 'Failed to connect to the API server'}`);
                }
            }
        }

        const totalTime = Date.now() - startTime;
        this.logger.log(`[CRON] Attendance sync completed in ${totalTime}ms (${(totalTime / 1000).toFixed(2)}s). Total records synced: ${totalSynced}`);
        return totalSynced;
    }

    private async logSyncAttempt(data: {
        facilityId?: Types.ObjectId;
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
                module: 'ATTENDANCE'
            });
        } catch (logError) {
            this.logger.error(`Failed to save sync log: ${logError.message}`, logError.stack);
            // Don't throw - logging failure shouldn't stop the sync
        }
    }

    // Manual trigger method for testing
    async triggerSync() {
        this.logger.log('Manual sync triggered - will sync for all facilities with API credentials');
        await this.syncAttendanceData();
    }
}

