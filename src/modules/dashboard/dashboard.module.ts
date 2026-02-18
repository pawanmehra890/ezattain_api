import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';
import { Device, DeviceSchema } from '../devices/entities/device.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';
import { Attendance, AttendanceSchema } from '../attendance/entities/attendance.entity';
import { CheckInCheckOut, CheckInCheckOutSchema } from '../check-in-check-out/entities/check-in-check-out.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { Department, DepartmentSchema } from '../departments/entities/department.entity';
import { LeaveRecord, LeaveRecordSchema } from '../leave-records/entities/leave-record.entity';
import { DayReport, DayReportSchema } from '../day-reports/entities/day-report.entity';
import { MonthReport, MonthReportSchema } from '../month-reports/entities/month-report.entity';
import { WorkOrder, WorkOrderSchema } from '../work-orders/entities/work-order.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Facility.name, schema: FacilitySchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: Client.name, schema: ClientSchema },
      { name: Device.name, schema: DeviceSchema },
      { name: Room.name, schema: RoomSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: CheckInCheckOut.name, schema: CheckInCheckOutSchema },
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: Department.name, schema: DepartmentSchema },
      { name: LeaveRecord.name, schema: LeaveRecordSchema },
      { name: DayReport.name, schema: DayReportSchema },
      { name: MonthReport.name, schema: MonthReportSchema },
      { name: WorkOrder.name, schema: WorkOrderSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}

