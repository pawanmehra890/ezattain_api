import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ApiSyncController } from "./api-sync.controller";
import { ApiSyncService } from "./api-sync.service";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { SyncState } from "../../common/entities/sync-state.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";
import { RedisModule } from "../redis/redis.module";
import { YunattLoggerService } from "../../common/services/yunatt-logger.service";
import { SyncStateService } from "./sync-state.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiSyncLog, SyncState, Shelter, StaffUser]),
    RedisModule,
  ],
  controllers: [ApiSyncController],
  providers: [ApiSyncService, SyncStateService, YunattLoggerService],
  exports: [ApiSyncService, SyncStateService, YunattLoggerService],
})
export class ApiSyncModule {}
