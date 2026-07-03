import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { InjectRedis } from "@nestjs-modules/ioredis";
import Redis from "ioredis";

@Injectable()
export class RedisLockService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisLockService.name);

  // Key prefixes
  private readonly LOCK_PREFIX = "sync:lock";
  private readonly RATE_LIMIT_PREFIX = "sync:last";
  private readonly STATUS_CACHE_KEY = "sync:status";

  constructor(@InjectRedis() private readonly redis: Redis) {}

  // ─── Distributed Lock ────────────────────────────────────────────────────────

  /**
   * Acquire a distributed lock for a sync module.
   * Returns true if lock acquired, false if already locked.
   * @param module  e.g. 'ATTENDANCE', 'DEPARTMENTS'
   * @param ttlSeconds  lock expiry (default: 10 minutes — safety net)
   */
  async acquireLock(module: string, ttlSeconds = 600): Promise<boolean> {
    const key = `${this.LOCK_PREFIX}:${module}`;
    // SET NX EX — atomic: only sets if key doesn't exist
    const result = await this.redis.set(key, "1", "EX", ttlSeconds, "NX");
    if (result === "OK") {
      this.logger.debug(`[Lock] Acquired: ${key}`);
      return true;
    }
    this.logger.warn(`[Lock] Already held: ${key} — skipping`);
    return false;
  }

  /**
   * Check whether a sync lock is currently held (without acquiring).
   */
  async isLockHeld(module: string): Promise<boolean> {
    const key = `${this.LOCK_PREFIX}:${module}`;
    const val = await this.redis.get(key);
    return val !== null;
  }

  /**
   * Release a distributed lock.
   */
  async releaseLock(module: string): Promise<void> {
    const key = `${this.LOCK_PREFIX}:${module}`;
    await this.redis.del(key);
    this.logger.debug(`[Lock] Released: ${key}`);
  }

  // ─── Rate Limit Cache ─────────────────────────────────────────────────────────

  /**
   * Record a successful sync timestamp for rate-limit tracking.
   */
  async recordSyncTimestamp(module: string, shelterId?: string): Promise<void> {
    const key = shelterId
      ? `${this.RATE_LIMIT_PREFIX}:${module}:${shelterId}`
      : `${this.RATE_LIMIT_PREFIX}:${module}`;
    await this.redis.set(key, Date.now().toString(), "EX", 3600); // 1hr TTL
  }

  /**
   * Get last sync timestamp from Redis cache.
   * Returns null if never synced (or cache expired).
   */
  async getLastSyncTimestamp(
    module: string,
    shelterId?: string,
  ): Promise<number | null> {
    const key = shelterId
      ? `${this.RATE_LIMIT_PREFIX}:${module}:${shelterId}`
      : `${this.RATE_LIMIT_PREFIX}:${module}`;
    const val = await this.redis.get(key);
    return val ? parseInt(val, 10) : null;
  }

  /**
   * Check if a module is within the rate-limit window (5 minutes).
   * Returns { canCall, remainingSeconds }.
   */
  async checkRateLimitCached(
    module: string,
    shelterId?: string,
    rateLimitMs = 5 * 60 * 1000,
  ): Promise<{
    canCall: boolean;
    remainingSeconds: number;
    lastCallAt: Date | null;
  }> {
    const lastTs = await this.getLastSyncTimestamp(module, shelterId);
    if (!lastTs)
      return { canCall: true, remainingSeconds: 0, lastCallAt: null };

    const diff = Date.now() - lastTs;
    if (diff >= rateLimitMs)
      return {
        canCall: true,
        remainingSeconds: 0,
        lastCallAt: new Date(lastTs),
      };

    const remaining = Math.ceil((rateLimitMs - diff) / 1000);
    return {
      canCall: false,
      remainingSeconds: remaining,
      lastCallAt: new Date(lastTs),
    };
  }

  // ─── Sync Status Cache ────────────────────────────────────────────────────────

  /**
   * Cache the sync status payload (for dashboard polling).
   */
  async cacheSyncStatus(data: object, ttlSeconds = 30): Promise<void> {
    await this.redis.set(
      this.STATUS_CACHE_KEY,
      JSON.stringify(data),
      "EX",
      ttlSeconds,
    );
  }

  /**
   * Get cached sync status. Returns null if stale/missing.
   */
  async getCachedSyncStatus(): Promise<object | null> {
    const val = await this.redis.get(this.STATUS_CACHE_KEY);
    return val ? JSON.parse(val) : null;
  }

  async invalidateSyncStatusCache(): Promise<void> {
    await this.redis.del(this.STATUS_CACHE_KEY);
  }

  // ─── Health Check ─────────────────────────────────────────────────────────────

  async ping(): Promise<boolean> {
    try {
      const result = await this.redis.ping();
      return result === "PONG";
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    this.redis.disconnect();
  }
}
