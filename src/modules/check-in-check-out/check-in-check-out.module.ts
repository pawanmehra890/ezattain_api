import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CheckInCheckOutController } from "./check-in-check-out.controller";
import { CheckInCheckOutService } from "./check-in-check-out.service";
import { CheckInCheckOut } from "./entities/check-in-check-out.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { Room } from "../rooms/entities/room.entity";
import { StaffUser } from "../users/entities/user.entity";
import { Employee } from "../employees/entities/employee.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { ClientPass } from "../passes/entities/client-pass.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CheckInCheckOut,
      Attendance,
      Room,
      StaffUser,
      Employee,
      Shelter,
      ClientPass,
    ]),
  ],
  controllers: [CheckInCheckOutController],
  providers: [CheckInCheckOutService],
  exports: [CheckInCheckOutService],
})
export class CheckInCheckOutModule {}
