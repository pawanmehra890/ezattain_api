import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { MonthReportsController } from './month-reports.controller';
import { MonthReportsService } from './month-reports.service';
import { MonthReportsCronService } from './month-reports-cron.service';
import { MonthReport } from './entities/month-report.entity';
import { Shelter } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([MonthReport, Shelter]),
    HttpModule.register({ timeout: 30000, maxRedirects: 5 }),
  ],
  controllers: [MonthReportsController],
  providers: [MonthReportsService, MonthReportsCronService],
  exports: [MonthReportsService],
})
export class MonthReportsModule {}
