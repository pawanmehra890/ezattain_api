import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { ClientsController } from './clients.controller';
import { ClientsService } from './clients.service';
import { Client, ClientSchema } from './entities/client.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';
import { Attendance, AttendanceSchema } from '../attendance/entities/attendance.entity';
import { ApiSyncLog, ApiSyncLogSchema } from '../../common/entities/api-sync-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Client.name, schema: ClientSchema },
      { name: Facility.name, schema: FacilitySchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: ApiSyncLog.name, schema: ApiSyncLogSchema },
    ]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [ClientsController],
  providers: [ClientsService],
  exports: [ClientsService],
})
export class ClientsModule { }

