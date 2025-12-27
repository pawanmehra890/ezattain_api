"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AttendanceService = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("@nestjs/mongoose");
const mongoose_2 = require("mongoose");
const attendance_entity_1 = require("./entities/attendance.entity");
let AttendanceService = class AttendanceService {
    attendanceModel;
    constructor(attendanceModel) {
        this.attendanceModel = attendanceModel;
    }
    async create(createAttendanceDto) {
        const existing = await this.attendanceModel.findOne({ id: createAttendanceDto.id });
        if (existing) {
            const updated = await this.attendanceModel.findByIdAndUpdate(existing._id, createAttendanceDto, {
                new: true,
            });
            if (!updated) {
                throw new Error('Failed to update attendance record');
            }
            return updated;
        }
        return this.attendanceModel.create(createAttendanceDto);
    }
    async bulkCreate(bulkCreateDto) {
        const results = {
            created: 0,
            updated: 0,
            errors: [],
        };
        for (const attendanceData of bulkCreateDto.rows) {
            try {
                const existing = await this.attendanceModel.findOne({ id: attendanceData.id });
                if (existing) {
                    await this.attendanceModel.findByIdAndUpdate(existing._id, attendanceData, {
                        new: true,
                    });
                    results.updated++;
                }
                else {
                    await this.attendanceModel.create(attendanceData);
                    results.created++;
                }
            }
            catch (error) {
                results.errors.push(`Error processing record ID ${attendanceData.id}: ${error.message}`);
            }
        }
        return {
            message: 'Attendance records processed successfully',
            results,
        };
    }
    async findAll(page = 1, limit = 10) {
        const skip = (page - 1) * limit;
        const [rows, total] = await Promise.all([
            this.attendanceModel.find().sort({ arriveTimeStr: -1 }).skip(skip).limit(limit).exec(),
            this.attendanceModel.countDocuments().exec(),
        ]);
        return {
            total,
            rows,
        };
    }
    async findByStaffId(staffId) {
        return this.attendanceModel.find({ staffId }).sort({ arriveTimeStr: -1 }).exec();
    }
    async findByStaffNumber(staffNumber) {
        return this.attendanceModel.find({ staffNumber }).sort({ arriveTimeStr: -1 }).exec();
    }
    async findByDateRange(startDate, endDate) {
        return this.attendanceModel
            .find({
            arriveTimeStr: {
                $gte: startDate,
                $lte: endDate,
            },
        })
            .sort({ arriveTimeStr: -1 })
            .exec();
    }
    async findByCustomerId(customerId) {
        return this.attendanceModel.find({ customerId }).sort({ arriveTimeStr: -1 }).exec();
    }
};
exports.AttendanceService = AttendanceService;
exports.AttendanceService = AttendanceService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, mongoose_1.InjectModel)(attendance_entity_1.Attendance.name)),
    __metadata("design:paramtypes", [mongoose_2.Model])
], AttendanceService);
//# sourceMappingURL=attendance.service.js.map