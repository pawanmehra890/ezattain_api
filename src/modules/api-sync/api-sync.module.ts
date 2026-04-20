import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiSyncController } from './api-sync.controller';
import { ApiSyncService } from './api-sync.service';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiSyncLog]),
    RedisModule,
  ],
  controllers: [ApiSyncController],
  providers: [ApiSyncService],
  exports: [ApiSyncService],
})
export class ApiSyncModule {}
