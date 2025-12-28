import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { AttendanceService } from './attendance.service';
export declare class AttendanceCronService {
    private readonly httpService;
    private readonly configService;
    private readonly attendanceService;
    private readonly logger;
    constructor(httpService: HttpService, configService: ConfigService, attendanceService: AttendanceService);
    handleCron(): Promise<void>;
    syncAttendanceData(): Promise<void>;
    triggerSync(): Promise<void>;
}
