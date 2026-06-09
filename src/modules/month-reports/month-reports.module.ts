import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { HttpModule } from "@nestjs/axios";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { YunattLoggerService } from "../../common/services/yunatt-logger.service";
import { MonthReportsController } from "./month-reports.controller";
import { MonthReportsService } from "./month-reports.service";
import { MonthReportsCronService } from "./month-reports-cron.service";
import { MonthReport } from "./entities/month-report.entity";
import { Shelter } from "../shelters/entities/shelter.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([MonthReport, Shelter, ApiSyncLog]),
    HttpModule.register({ timeout: 30000, maxRedirects: 5 }),
  ],
  controllers: [MonthReportsController],
  providers: [
    MonthReportsService,
    MonthReportsCronService,
    YunattLoggerService,
  ],
  exports: [MonthReportsService],
})
export class MonthReportsModule {}
