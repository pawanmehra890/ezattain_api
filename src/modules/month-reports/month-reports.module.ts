import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { MonthReportsController } from './month-reports.controller';
import { MonthReportsService } from './month-reports.service';
import { MonthReportsCronService } from './month-reports-cron.service';
import { MonthReport, MonthReportSchema } from './entities/month-report.entity';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: MonthReport.name, schema: MonthReportSchema }]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [MonthReportsController],
  providers: [MonthReportsService, MonthReportsCronService],
  exports: [MonthReportsService],
})
export class MonthReportsModule {}

