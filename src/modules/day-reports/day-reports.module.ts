import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { DayReportsController } from './day-reports.controller';
import { DayReportsService } from './day-reports.service';
import { DayReportsCronService } from './day-reports-cron.service';
import { DayReport } from './entities/day-report.entity';
import { Shelter } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([DayReport, Shelter]),
    HttpModule.register({ timeout: 30000, maxRedirects: 5 }),
  ],
  controllers: [DayReportsController],
  providers: [DayReportsService, DayReportsCronService],
  exports: [DayReportsService],
})
export class DayReportsModule {}
