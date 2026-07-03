import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { AttendanceCronService } from "./attendance-cron.service";
import { Attendance } from "./entities/attendance.entity";
import { Device } from "../devices/entities/device.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { StaffUser } from "../users/entities/user.entity";
import { RoomsModule } from "../rooms/rooms.module";
import { ApiSyncModule } from "../api-sync/api-sync.module";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { ClientPass } from "../passes/entities/client-pass.entity";
import { Client } from "../clients/entities/client.entity";
import { YunattLoggerService } from "../../common/services/yunatt-logger.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Attendance,
      ApiSyncLog,
      Device,
      Room,
      BedAssignmentHistory,
      StaffUser,
      Shelter,
      Employee,
      EmployeeFacility,
      ClientPass,
      Client,
    ]),
    HttpModule.register({ timeout: 120000, maxRedirects: 5 }),
    RoomsModule,
    ApiSyncModule,
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceCronService, YunattLoggerService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
