import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { Device } from './entities/device.entity';
import { DeviceDeleteLog } from './entities/device-delete-log.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { EmailModule } from '../email/email.module';
import { MemberPlansModule } from '../member-plans/member-plans.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Device, DeviceDeleteLog, Shelter, ApiSyncLog]),
    HttpModule.register({ timeout: 5000, maxRedirects: 5 }),
    EmailModule,
    MemberPlansModule,
  ],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule { }
