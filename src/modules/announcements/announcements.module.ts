import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AnnouncementsController } from "./announcements.controller";
import { AnnouncementsService } from "./announcements.service";
import { Announcement } from "./entities/announcement.entity";
import { AnnouncementHistory } from "./entities/announcement-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { EmailModule } from "../email/email.module";
import { SmsModule } from "../sms/sms.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Announcement,
      AnnouncementHistory,
      Shelter,
      StaffUser,
      AuthUser,
    ]),
    EmailModule,
    SmsModule,
  ],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
