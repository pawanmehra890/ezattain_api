import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { ClientsController } from "./clients.controller";
import { ClientsService } from "./clients.service";
import { Client } from "./entities/client.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { Room } from "../rooms/entities/room.entity";
import { StaffUser } from "../users/entities/user.entity";
import { MemberPlansModule } from "../member-plans/member-plans.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Client,
      Shelter,
      Employee,
      Attendance,
      ApiSyncLog,
      Room,
      StaffUser,
    ]),
    HttpModule.register({ timeout: 5000, maxRedirects: 5 }),
    MemberPlansModule,
  ],
  controllers: [ClientsController],
  providers: [ClientsService],
  exports: [ClientsService],
})
export class ClientsModule {}
