import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiSyncController } from './api-sync.controller';
import { ApiSyncService } from './api-sync.service';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiSyncLog]),
  ],
  controllers: [ApiSyncController],
  providers: [ApiSyncService],
  exports: [ApiSyncService],
})
export class ApiSyncModule {}
