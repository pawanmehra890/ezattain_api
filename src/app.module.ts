import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
// import { MongooseModule } from '@nestjs/mongoose';
import { APP_GUARD } from "@nestjs/core";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { ScheduleModule } from "@nestjs/schedule";
// import { getDatabaseConfig } from './config/database.config';
import { AuthModule } from "./modules/auth/auth.module";
import { RoomsModule } from "./modules/rooms/rooms.module";
import { AttendanceModule } from "./modules/attendance/attendance.module";
import { DepartmentsModule } from "./modules/departments/departments.module";
import { UsersModule } from "./modules/users/users.module";
import { DayReportsModule } from "./modules/day-reports/day-reports.module";
import { MonthReportsModule } from "./modules/month-reports/month-reports.module";
import { LeaveRecordsModule } from "./modules/leave-records/leave-records.module";
import { DevicesModule } from "./modules/devices/devices.module";
import { SheltersModule } from "./modules/shelters/shelters.module";
import { EmployeesModule } from "./modules/employees/employees.module";
import { EmployeeInvitationsModule } from "./modules/employee-invitations/employee-invitations.module";
import { CheckInCheckOutModule } from "./modules/check-in-check-out/check-in-check-out.module";
import { ClientsModule } from "./modules/clients/clients.module";
import { DashboardModule } from "./modules/dashboard/dashboard.module";
import { LogoModule } from "./modules/logo/logo.module";
import { WorkOrdersModule } from "./modules/work-orders/work-orders.module";
import { AnnouncementsModule } from "./modules/announcements/announcements.module";
import { ApiSyncModule } from "./modules/api-sync/api-sync.module";
import { OrganisationsModule } from "./modules/organisations/organisations.module";
import { PassesModule } from "./modules/passes/passes.module";
import { RolesModule } from "./modules/roles/roles.module";
import { MemberPlansModule } from "./modules/member-plans/member-plans.module";
import { GeoModule } from "./modules/geo/geo.module";
import { RedisModule } from "./modules/redis/redis.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { TypeOrmModule } from "@nestjs/typeorm";
import { NightRostersModule } from "./modules/night-rosters/night-rosters.module";
import { DepartmentMasterModule } from "./modules/department-master/department-master.module";
import { AdminNotificationsModule } from "./modules/admin-notifications/admin-notifications.module";
import { CouponsModule } from "./modules/coupons/coupons.module";
import { MenusModule } from "./modules/menus/menus.module";
import { AuditLogsModule } from "./modules/audit-logs/audit-logs.module";


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ".env",
    }),
    // MongooseModule.forRootAsync({
    //   useFactory: getDatabaseConfig,
    // }),
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get<string>("DB_HOST"),
        port: parseInt(config.get<string>("DB_PORT") || "5432", 10),
        username: config.get<string>("DB_USERNAME"),
        password: config.get<string>("DB_PASSWORD"),
        database: config.get<string>("DB_NAME"),
        entities: [__dirname + "/**/*.entity.{js,ts}"],
        // DB_SYNC=true runs ALTER on all tables — requires DB user to OWN every table (e.g. shelters).
        // Use scripts/*.sql for schema changes when the app user is not the table owner (common on MAMP).
        synchronize: config.get("DB_SYNC") === "true",
        uuidExtension: "pgcrypto",
      }),
      inject: [ConfigService],
    }),
    RedisModule,
    AuthModule,
    RoomsModule,
    AttendanceModule,
    DepartmentsModule,
    UsersModule,
    DayReportsModule,
    MonthReportsModule,
    LeaveRecordsModule,
    DevicesModule,
    SheltersModule,
    EmployeesModule,
    EmployeeInvitationsModule,
    CheckInCheckOutModule,
    ClientsModule,
    DashboardModule,
    LogoModule,
    WorkOrdersModule,
    AnnouncementsModule,
    ApiSyncModule,
    OrganisationsModule,
    PassesModule,
    RolesModule,
    MemberPlansModule,
    GeoModule,
    NightRostersModule,
    DepartmentMasterModule,
    AdminNotificationsModule,
    CouponsModule,
    MenusModule,
    AuditLogsModule,
  ],

  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule { }
