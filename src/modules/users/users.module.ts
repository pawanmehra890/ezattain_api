import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { YunattLoggerService } from "../../common/services/yunatt-logger.service";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";
import { UsersCronService } from "./users-cron.service";
import { StaffUser } from "./entities/user.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { CheckInCheckOut } from "../check-in-check-out/entities/check-in-check-out.entity";
import { Client } from "../clients/entities/client.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { Department } from "../departments/entities/department.entity";
import { SmsModule } from "../sms/sms.module";
import { EmailModule } from "../email/email.module";
import { UsersClientVerificationService } from "./users-client-verification.service";
import { MemberPlansModule } from "../member-plans/member-plans.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StaffUser,
      Shelter,
      Room,
      BedAssignmentHistory,
      CheckInCheckOut,
      Client,
      Attendance,
      ApiSyncLog,
      Department,
    ]),
    HttpModule.register({ timeout: 5000, maxRedirects: 5 }),
    SmsModule,
    EmailModule,
    MemberPlansModule,
  ],
  controllers: [UsersController],
  providers: [
    UsersService,
    UsersCronService,
    YunattLoggerService,
    UsersClientVerificationService,
  ],
  exports: [UsersService],
})
export class UsersModule {}
