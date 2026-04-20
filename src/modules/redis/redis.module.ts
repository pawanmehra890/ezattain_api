import { Module, Global } from '@nestjs/common';
import { InjectRedis, RedisModule as IoRedisModule } from '@nestjs-modules/ioredis';
import Redis from 'ioredis';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisLockService } from './redis-lock.service';

@Global()
@Module({
  imports: [
    IoRedisModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({
        type: 'single',
        url: config.get<string>('REDIS_URL') || `redis://${config.get<string>('REDIS_HOST') || '127.0.0.1'}:${config.get<string>('REDIS_PORT') || 6379}`,
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [RedisLockService],
  exports: [IoRedisModule, RedisLockService],
})
export class RedisModule {}
