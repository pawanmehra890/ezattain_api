import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { DayReportsController } from './day-reports.controller';
import { DayReportsService } from './day-reports.service';
import { DayReportsCronService } from './day-reports-cron.service';
import { DayReport, DayReportSchema } from './entities/day-report.entity';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: DayReport.name, schema: DayReportSchema }]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [DayReportsController],
  providers: [DayReportsService, DayReportsCronService],
  exports: [DayReportsService],
})
export class DayReportsModule {}

