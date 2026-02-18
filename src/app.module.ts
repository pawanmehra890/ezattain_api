import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { getDatabaseConfig } from './config/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { DepartmentsModule } from './modules/departments/departments.module';
import { UsersModule } from './modules/users/users.module';
import { DayReportsModule } from './modules/day-reports/day-reports.module';
import { MonthReportsModule } from './modules/month-reports/month-reports.module';
import { LeaveRecordsModule } from './modules/leave-records/leave-records.module';
import { DevicesModule } from './modules/devices/devices.module';
import { FacilitiesModule } from './modules/facilities/facilities.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { CheckInCheckOutModule } from './modules/check-in-check-out/check-in-check-out.module';
import { ClientsModule } from './modules/clients/clients.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { LogoModule } from './modules/logo/logo.module';
import { WorkOrdersModule } from './modules/work-orders/work-orders.module';
import { AnnouncementsModule } from './modules/announcements/announcements.module';
import { ApiSyncModule } from './modules/api-sync/api-sync.module';
import { OrganisationsModule } from './modules/organisations/organisations.module';
import { PassesModule } from './modules/passes/passes.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ScheduleModule.forRoot(),
    MongooseModule.forRootAsync({
      useFactory: getDatabaseConfig,
    }),
    AuthModule,
    RoomsModule,
    AttendanceModule,
    DepartmentsModule,
    UsersModule,
    DayReportsModule,
    MonthReportsModule,
    LeaveRecordsModule,
    DevicesModule,
    FacilitiesModule,
    EmployeesModule,
    CheckInCheckOutModule,
    ClientsModule,
    DashboardModule,
    LogoModule,
    WorkOrdersModule,
    AnnouncementsModule,
    ApiSyncModule,
    OrganisationsModule,
    PassesModule,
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
