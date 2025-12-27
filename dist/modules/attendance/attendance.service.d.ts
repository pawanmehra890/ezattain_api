import { Model } from 'mongoose';
import { Attendance, AttendanceDocument } from './entities/attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';
export declare class AttendanceService {
    private attendanceModel;
    constructor(attendanceModel: Model<AttendanceDocument>);
    create(createAttendanceDto: CreateAttendanceDto): Promise<Attendance>;
    bulkCreate(bulkCreateDto: BulkCreateAttendanceDto): Promise<{
        message: string;
        results: {
            created: number;
            updated: number;
            errors: string[];
        };
    }>;
    findAll(page?: number, limit?: number): Promise<{
        total: number;
        rows: (import("mongoose").Document<unknown, {}, AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
            _id: import("mongoose").Types.ObjectId;
        }> & {
            __v: number;
        })[];
    }>;
    findByStaffId(staffId: number): Promise<(import("mongoose").Document<unknown, {}, AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByStaffNumber(staffNumber: string): Promise<(import("mongoose").Document<unknown, {}, AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByDateRange(startDate: string, endDate: string): Promise<(import("mongoose").Document<unknown, {}, AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
    findByCustomerId(customerId: number): Promise<(import("mongoose").Document<unknown, {}, AttendanceDocument, {}, import("mongoose").DefaultSchemaOptions> & Attendance & import("mongoose").Document<import("mongoose").Types.ObjectId, any, any, Record<string, any>, {}> & Required<{
        _id: import("mongoose").Types.ObjectId;
    }> & {
        __v: number;
    })[]>;
}
