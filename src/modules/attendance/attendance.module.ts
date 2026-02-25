import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { AttendanceCronService } from './attendance-cron.service';
import { Attendance, AttendanceSchema } from './entities/attendance.entity';
import { Device, DeviceSchema } from '../devices/entities/device.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';
import { BedAssignmentHistory, BedAssignmentHistorySchema } from '../rooms/entities/bed-assignment-history.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { RoomsService } from '../rooms/rooms.service';

import { ApiSyncLog, ApiSyncLogSchema } from '../../common/entities/api-sync-log.entity';
import { ClientPass, ClientPassSchema } from '../passes/entities/client-pass.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Attendance.name, schema: AttendanceSchema },
      { name: ApiSyncLog.name, schema: ApiSyncLogSchema },
      { name: Device.name, schema: DeviceSchema },
      { name: Room.name, schema: RoomSchema },
      { name: BedAssignmentHistory.name, schema: BedAssignmentHistorySchema },
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: Shelter.name, schema: ShelterSchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: ClientPass.name, schema: ClientPassSchema },
      { name: Client.name, schema: ClientSchema },
    ]),
    HttpModule.register({
      timeout: 120000, // 2 minutes
      maxRedirects: 5,
    }),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceCronService, RoomsService],
  exports: [AttendanceService],
})
export class AttendanceModule { }

