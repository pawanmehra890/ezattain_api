import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { LeaveRecordsController } from './leave-records.controller';
import { LeaveRecordsService } from './leave-records.service';
import { LeaveRecordsCronService } from './leave-records-cron.service';
import { LeaveRecord, LeaveRecordSchema } from './entities/leave-record.entity';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: LeaveRecord.name, schema: LeaveRecordSchema }]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
  ],
  controllers: [LeaveRecordsController],
  providers: [LeaveRecordsService, LeaveRecordsCronService],
  exports: [LeaveRecordsService],
})
export class LeaveRecordsModule {}

