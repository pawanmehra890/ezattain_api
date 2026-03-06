import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CheckInCheckOutController } from './check-in-check-out.controller';
import { CheckInCheckOutService } from './check-in-check-out.service';
import { CheckInCheckOut, CheckInCheckOutSchema } from './entities/check-in-check-out.entity';
import { Attendance, AttendanceSchema } from '../attendance/entities/attendance.entity';
import { Room, RoomSchema } from '../rooms/entities/room.entity';
import { StaffUser, StaffUserSchema } from '../users/entities/user.entity';
import { Employee, EmployeeSchema } from '../employees/entities/employee.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { ClientPass, ClientPassSchema } from '../passes/entities/client-pass.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CheckInCheckOut.name, schema: CheckInCheckOutSchema },
      { name: Attendance.name, schema: AttendanceSchema },
      { name: Room.name, schema: RoomSchema },
      { name: StaffUser.name, schema: StaffUserSchema },
      { name: Employee.name, schema: EmployeeSchema },
      { name: Shelter.name, schema: ShelterSchema },
      { name: ClientPass.name, schema: ClientPassSchema },
    ]),
  ],
  controllers: [CheckInCheckOutController],
  providers: [CheckInCheckOutService],
  exports: [CheckInCheckOutService],
})
export class CheckInCheckOutModule { }

