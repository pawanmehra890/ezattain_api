import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApiSyncController } from './api-sync.controller';
import { ApiSyncService } from './api-sync.service';
import { ApiSyncLog, ApiSyncLogSchema } from '../../common/entities/api-sync-log.entity';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ApiSyncLog.name, schema: ApiSyncLogSchema },
    ]),
  ],
  controllers: [ApiSyncController],
  providers: [ApiSyncService],
  exports: [ApiSyncService],
})
export class ApiSyncModule {}
