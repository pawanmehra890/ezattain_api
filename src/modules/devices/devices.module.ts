import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HttpModule } from '@nestjs/axios';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { Device, DeviceSchema } from './entities/device.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { ApiSyncLog, ApiSyncLogSchema } from '../../common/entities/api-sync-log.entity';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Device.name, schema: DeviceSchema },
      { name: Facility.name, schema: FacilitySchema },
      { name: ApiSyncLog.name, schema: ApiSyncLogSchema },
    ]),
    HttpModule.register({
      timeout: 5000,
      maxRedirects: 5,
    }),
    EmailModule,
  ],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule { }

