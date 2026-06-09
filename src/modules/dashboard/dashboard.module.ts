import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { Client } from "../clients/entities/client.entity";
import { Device } from "../devices/entities/device.entity";
import { Room } from "../rooms/entities/room.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { CheckInCheckOut } from "../check-in-check-out/entities/check-in-check-out.entity";
import { StaffUser } from "../users/entities/user.entity";
import { Department } from "../departments/entities/department.entity";
import { LeaveRecord } from "../leave-records/entities/leave-record.entity";
import { DayReport } from "../day-reports/entities/day-report.entity";
import { MonthReport } from "../month-reports/entities/month-report.entity";
import { WorkOrder } from "../work-orders/entities/work-order.entity";
import { StaffFacilityScopeModule } from "../../common/staff-facility-scope.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Shelter,
      Employee,
      Client,
      Device,
      Room,
      Attendance,
      CheckInCheckOut,
      StaffUser,
      Department,
      LeaveRecord,
      DayReport,
      MonthReport,
      WorkOrder,
    ]),
    StaffFacilityScopeModule,
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
