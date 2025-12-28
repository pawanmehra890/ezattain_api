import { AttendanceService } from './attendance.service';
import { AttendanceCronService } from './attendance-cron.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
export declare class AttendanceController {
    private readonly attendanceService;
    private readonly attendanceCronService;
    constructor(attendanceService: AttendanceService, attendanceCronService: AttendanceCronService);
    create(createAttendanceDto: CreateAttendanceDto): Promise<import("./entities/attendance.entity").Attendance>;
    bulkCreate(bulkCreateDto: BulkCreateAttendanceDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    sync(data: {
        result: number;
        errCode: number;
        msg: string;
        data: {
            total: number;
            rows: CreateAttendanceDto[];
        };
    }): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    } | {
        message: string;
    }>;
    findAll(page?: string, limit?: string): Promise<{
        total: number;
        rows: (import("mongoose").Document<unknown, {}, import("./entities/attendance.entity").AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/attendance.entity").Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
            _id: import("mongoose").Types.ObjectId;
        }> & {
            __v: number;
        })[];
    }>;
    findByStaffId(staffId: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/attendance.entity").AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/attendance.entity").Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByStaffNumber(staffNumber: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/attendance.entity").AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/attendance.entity").Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByCustomerId(customerId: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/attendance.entity").AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/attendance.entity").Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByDateRange(startDate: string, endDate: string): Promise<(import("mongoose").Document<unknown, {}, import("./entities/attendance.entity").AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & import("./entities/attendance.entity").Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    syncNow(): Promise<{
        message: string;
    }>;
}
