"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const mongoose_1 = require("@nestjs/mongoose");
const schedule_1 = require("@nestjs/schedule");
const core_1 = require("@nestjs/core");
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const database_config_1 = require("./config/database.config");
const auth_module_1 = require("./modules/auth/auth.module");
const rooms_module_1 = require("./modules/rooms/rooms.module");
const attendance_module_1 = require("./modules/attendance/attendance.module");
const departments_module_1 = require("./modules/departments/departments.module");
const users_module_1 = require("./modules/users/users.module");
const day_reports_module_1 = require("./modules/day-reports/day-reports.module");
const month_reports_module_1 = require("./modules/month-reports/month-reports.module");
const leave_records_module_1 = require("./modules/leave-records/leave-records.module");
const jwt_auth_guard_1 = require("./common/guards/jwt-auth.guard");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                envFilePath: '.env',
            }),
            schedule_1.ScheduleModule.forRoot(),
            mongoose_1.MongooseModule.forRootAsync({
                useFactory: database_config_1.getDatabaseConfig,
            }),
            auth_module_1.AuthModule,
            rooms_module_1.RoomsModule,
            attendance_module_1.AttendanceModule,
            departments_module_1.DepartmentsModule,
            users_module_1.UsersModule,
            day_reports_module_1.DayReportsModule,
            month_reports_module_1.MonthReportsModule,
            leave_records_module_1.LeaveRecordsModule,
        ],
        controllers: [app_controller_1.AppController],
        providers: [
            app_service_1.AppService,
            {
                provide: core_1.APP_GUARD,
                useClass: jwt_auth_guard_1.JwtAuthGuard,
            },
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map