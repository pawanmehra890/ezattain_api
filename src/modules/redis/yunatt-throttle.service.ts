import { Injectable, Logger } from "@nestjs/common";
import { InjectRedis } from "@nestjs-modules/ioredis";
import Redis from "ioredis";

/**
 * YunattThrottleService — global cross-shelter, cross-module API throttle.
 *
 * Problem: Yunatt rate-limits per account/IP. When multiple shelters are synced
 * back-to-back, the second shelter's call immediately hits the rate limit even
 * though it uses a different token — because the limit is server-side global.
 *
 * Solution: A single Redis key acts as a global "last Yunatt call" timestamp.
 * Before every Yunatt API call, acquire a slot. If the minimum gap hasn't elapsed,
 * wait until it has. This serialises all outbound Yunatt calls globally.
 *
 * MIN_GAP_MS = 120000ms (2 min between calls) — matches Yunatt's server-side cooldown.
 * Override via YUNATT_MIN_GAP_MS env var if needed.
 */
@Injectable()
export class YunattThrottleService {
  private readonly logger = new Logger(YunattThrottleService.name);
  private readonly LAST_CALL_KEY = "yunatt:last_call_ts";
  private readonly MIN_GAP_MS = parseInt(
    process.env.YUNATT_MIN_GAP_MS || "120000",
    10,
  ); // 2 minutes between Yunatt API calls
  private readonly ACQUIRE_LOCK_KEY = "yunatt:throttle_lock";

  constructor(@InjectRedis() private readonly redis: Redis) {}

  /**
   * Call this before every Yunatt HTTP request.
   * Waits until the minimum gap since the last call has elapsed,
   * then atomically marks the current time as the new last call.
   */
  async acquireSlot(callerLabel = "unknown"): Promise<void> {
    const maxWaitMs = 1_800_000; // wait up to 30 min (covers queued multi-module 2-min gaps)
    const waited = await this.waitForSlot(callerLabel, maxWaitMs);
    if (waited > 0) {
      this.logger.debug(
        `[Throttle] ${callerLabel} waited ${waited}ms for Yunatt slot`,
      );
    }
  }

  private async waitForSlot(
    callerLabel: string,
    maxWaitMs: number,
  ): Promise<number> {
    const start = Date.now();

    while (true) {
      // Acquire a short mutex so two concurrent callers don't both read
      // the same stale timestamp and both proceed simultaneously
      const lockAcquired = await this.redis.set(
        this.ACQUIRE_LOCK_KEY,
        "1",
        "EX",
        1,
        "NX", // 1s TTL, only set if not exists
      );

      if (lockAcquired !== "OK") {
        // Someone else is inside — back off briefly and retry
        await this.sleep(50);
        if (Date.now() - start > maxWaitMs) {
          this.logger.warn(
            `[Throttle] ${callerLabel} gave up waiting for throttle lock after ${maxWaitMs}ms`,
          );
          return Date.now() - start;
        }
        continue;
      }

      try {
        const lastCallRaw = await this.redis.get(this.LAST_CALL_KEY);
        const lastCallTs = lastCallRaw ? parseInt(lastCallRaw, 10) : 0;
        const elapsed = Date.now() - lastCallTs;

        if (elapsed >= this.MIN_GAP_MS) {
          // Slot is free — claim it immediately
          await this.redis.set(
            this.LAST_CALL_KEY,
            Date.now().toString(),
            "EX",
            600,
          ); // 10 min TTL
          return Date.now() - start;
        }

        // Need to wait — release lock, sleep the remaining gap, then retry
        const remaining = this.MIN_GAP_MS - elapsed;
        await this.redis.del(this.ACQUIRE_LOCK_KEY);
        await this.sleep(Math.min(remaining, 5_000)); // sleep in 5s chunks (2-min gap = ~24 polls)

        if (Date.now() - start > maxWaitMs) {
          this.logger.warn(
            `[Throttle] ${callerLabel} exceeded max wait ${maxWaitMs}ms`,
          );
          return Date.now() - start;
        }
      } finally {
        // Always release the mutex (del is idempotent)
        await this.redis.del(this.ACQUIRE_LOCK_KEY).catch(() => {});
      }
    }
  }

  /**
   * Call this after a 400005 rate-limit error to back off globally.
   * All callers will be forced to wait BACKOFF_MS before the next call.
   */
  async applyRateLimitBackoff(backoffMs = 60_000): Promise<void> {
    // Set last_call_ts to "now + backoff" so all callers wait the full backoff
    const futureTs = Date.now() + backoffMs - this.MIN_GAP_MS;
    await this.redis.set(this.LAST_CALL_KEY, futureTs.toString(), "EX", 600); // 10 min TTL
    this.logger.warn(
      `[Throttle] Rate limit backoff applied — all Yunatt calls paused for ${backoffMs}ms`,
    );
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }
}
