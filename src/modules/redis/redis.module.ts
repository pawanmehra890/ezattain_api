import { Module, Global } from "@nestjs/common";
import { RedisModule as IoRedisModule } from "@nestjs-modules/ioredis";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { RedisLockService } from "./redis-lock.service";
import { YunattThrottleService } from "./yunatt-throttle.service";

@Global()
@Module({
  imports: [
    IoRedisModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        type: "single",
        url:
          config.get<string>("REDIS_URL") ||
          `redis://${config.get<string>("REDIS_HOST") || "127.0.0.1"}:${config.get<string>("REDIS_PORT") || 6379}`,
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [RedisLockService, YunattThrottleService],
  exports: [IoRedisModule, RedisLockService, YunattThrottleService],
})
export class RedisModule {}
