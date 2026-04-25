import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { YunattLoggerService } from '../../common/services/yunatt-logger.service';
import { DayReportsController } from './day-reports.controller';
import { DayReportsService } from './day-reports.service';
import { DayReportsCronService } from './day-reports-cron.service';
import { DayReport } from './entities/day-report.entity';
import { Shelter } from '../shelters/entities/shelter.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([DayReport, Shelter, ApiSyncLog]),
    HttpModule.register({ timeout: 30000, maxRedirects: 5 }),
  ],
  controllers: [DayReportsController],
  providers: [DayReportsService, DayReportsCronService, YunattLoggerService],
  exports: [DayReportsService],
})
export class DayReportsModule {}
