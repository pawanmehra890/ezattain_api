import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersCronService } from './users-cron.service';
import { StaffUser, StaffUserSchema } from './entities/user.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';
import { CheckInCheckOut, CheckInCheckOutSchema } from '../check-in-check-out/entities/check-in-check-out.entity';
import { Client, ClientSchema } from '../clients/entities/client.entity';
import { Attendance, AttendanceSchema } from '../attendance/entities/attendance.entity';
import { ApiSyncLog, ApiSyncLogSchema } from '../../common/entities/api-sync-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: Facility.name, schema: FacilitySchema },
      { name: Room.name, schema: RoomSchema },
      { name: CheckInCheckOut.name, schema: CheckInCheckOutSchema },
      { name: Client.name, schema: ClientSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: ApiSyncLog.name, schema: ApiSyncLogSchema },
    ]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [UsersController],
  providers: [UsersService, UsersCronService],
  exports: [UsersService],
})
export class UsersModule { }

