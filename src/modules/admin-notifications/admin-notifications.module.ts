import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AdminNotificationsController } from "./admin-notifications.controller";
import { AdminNotificationsService } from "./admin-notifications.service";
import { AdminNotification } from "./entities/admin-notification.entity";
import { CompanyRegistrationRequest } from "../auth/entities/company-registration-request.entity";
import { Shelter } from "../shelters/entities/shelter.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AdminNotification,
      CompanyRegistrationRequest,
      Shelter,
    ]),
  ],
  controllers: [AdminNotificationsController],
  providers: [AdminNotificationsService],
  exports: [AdminNotificationsService],
})
export class AdminNotificationsModule {}
