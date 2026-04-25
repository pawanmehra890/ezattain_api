import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { YunattLoggerService } from '../../common/services/yunatt-logger.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { UsersCronService } from './users-cron.service';
import { StaffUser } from './entities/user.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Room } from '../rooms/entities/room.entity';
import { CheckInCheckOut } from '../check-in-check-out/entities/check-in-check-out.entity';
import { Client } from '../clients/entities/client.entity';
import { Attendance } from '../attendance/entities/attendance.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([StaffUser, Shelter, Room, CheckInCheckOut, Client, Attendance, ApiSyncLog]),
    HttpModule.register({ timeout: 5000, maxRedirects: 5 }),
  ],
  controllers: [UsersController],
  providers: [UsersService, UsersCronService, YunattLoggerService],
  exports: [UsersService],
})
export class UsersModule { }
