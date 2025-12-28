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
exports.AttendanceController = void 0;
const common_1 = require("@nestjs/common");
const attendance_service_1 = require("./attendance.service");
const attendance_cron_service_1 = require("./attendance-cron.service");
const create_attendance_dto_1 = require("./dto/create-attendance.dto");
const bulk_create_attendance_dto_1 = require("./dto/bulk-create-attendance.dto");
let AttendanceController = class AttendanceController {
    attendanceService;
    attendanceCronService;
    constructor(attendanceService, attendanceCronService) {
        this.attendanceService = attendanceService;
        this.attendanceCronService = attendanceCronService;
    }
    async create(createAttendanceDto) {
        return this.attendanceService.create(createAttendanceDto);
    }
    async bulkCreate(bulkCreateDto) {
        return this.attendanceService.bulkCreate(bulkCreateDto);
    }
    async sync(data) {
        if (data.data && data.data.rows) {
            const bulkCreateDto = {
                rows: data.data.rows,
            };
            return this.attendanceService.bulkCreate(bulkCreateDto);
        }
        return { message: 'Invalid data format' };
    }
    async findAll(page, limit) {
        const pageNum = page ? parseInt(page, 10) : 1;
        const limitNum = limit ? parseInt(limit, 10) : 10;
        return this.attendanceService.findAll(pageNum, limitNum);
    }
    async findByStaffId(staffId) {
        return this.attendanceService.findByStaffId(parseInt(staffId, 10));
    }
    async findByStaffNumber(staffNumber) {
        return this.attendanceService.findByStaffNumber(staffNumber);
    }
    async findByCustomerId(customerId) {
        return this.attendanceService.findByCustomerId(parseInt(customerId, 10));
    }
    async findByDateRange(startDate, endDate) {
        return this.attendanceService.findByDateRange(startDate, endDate);
    }
    async syncNow() {
        await this.attendanceCronService.triggerSync();
        return { message: 'Sync triggered successfully' };
    }
};
exports.AttendanceController = AttendanceController;
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_attendance_dto_1.CreateAttendanceDto]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "create", null);
__decorate([
    (0, common_1.Post)('bulk'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [bulk_create_attendance_dto_1.BulkCreateAttendanceDto]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "bulkCreate", null);
__decorate([
    (0, common_1.Post)('sync'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "sync", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Query)('page')),
    __param(1, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('staff/:staffId'),
    __param(0, (0, common_1.Param)('staffId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "findByStaffId", null);
__decorate([
    (0, common_1.Get)('staff-number/:staffNumber'),
    __param(0, (0, common_1.Param)('staffNumber')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "findByStaffNumber", null);
__decorate([
    (0, common_1.Get)('customer/:customerId'),
    __param(0, (0, common_1.Param)('customerId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "findByCustomerId", null);
__decorate([
    (0, common_1.Get)('date-range'),
    __param(0, (0, common_1.Query)('startDate')),
    __param(1, (0, common_1.Query)('endDate')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "findByDateRange", null);
__decorate([
    (0, common_1.Post)('sync-now'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AttendanceController.prototype, "syncNow", null);
exports.AttendanceController = AttendanceController = __decorate([
    (0, common_1.Controller)('attendance'),
    __metadata("design:paramtypes", [attendance_service_1.AttendanceService,
        attendance_cron_service_1.AttendanceCronService])
], AttendanceController);
//# sourceMappingURL=attendance.controller.js.map