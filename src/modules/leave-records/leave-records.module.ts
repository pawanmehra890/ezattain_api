import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { YunattLoggerService } from "../../common/services/yunatt-logger.service";
import { LeaveRecordsController } from "./leave-records.controller";
import { LeaveRecordsService } from "./leave-records.service";
import { LeaveRecordsCronService } from "./leave-records-cron.service";
import { LeaveRecord } from "./entities/leave-record.entity";
import { Shelter } from "../shelters/entities/shelter.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaveRecord, Shelter, ApiSyncLog]),
    HttpModule.register({ timeout: 30000, maxRedirects: 5 }),
  ],
  controllers: [LeaveRecordsController],
  providers: [
    LeaveRecordsService,
    LeaveRecordsCronService,
    YunattLoggerService,
  ],
  exports: [LeaveRecordsService],
})
export class LeaveRecordsModule {}
