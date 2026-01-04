import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { AttendanceCronService } from './attendance-cron.service';
import { Attendance, AttendanceSchema } from './entities/attendance.entity';
import { Device, DeviceSchema } from '../devices/entities/device.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Attendance.name, schema: AttendanceSchema },
      { name: Device.name, schema: DeviceSchema },
      { name: Room.name, schema: RoomSchema },
    ]),
    HttpModule.register({
      timeout: 120000, // 2 minutes
      maxRedirects: 5,
    }),
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService, AttendanceCronService],
  exports: [AttendanceService],
})
export class AttendanceModule { }

