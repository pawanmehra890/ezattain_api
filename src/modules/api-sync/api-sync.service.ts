import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";
import { RedisLockService } from "../redis/redis-lock.service";

@Injectable()
export class ApiSyncService {
  private readonly logger = new Logger(ApiSyncService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000;

  constructor(
    @InjectRepository(ApiSyncLog)
    private apiSyncLogRepo: Repository<ApiSyncLog>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(StaffUser) private userRepo: Repository<StaffUser>,
    private readonly redisLock: RedisLockService,
  ) {}

  async checkRateLimit(module: string, shelterId?: string) {
    // Try Redis cache first (fast path)
    try {
      const cached = await this.redisLock.checkRateLimitCached(
        module,
        shelterId,
        this.RATE_LIMIT_MS,
      );
      if (cached.lastCallAt !== null) {
        // Cache hit — return without DB query
        if (cached.canCall) {
          return {
            canCall: true,
            lastCallAt: cached.lastCallAt,
            nextAllowedAt: null,
            remainingSeconds: 0,
            message: "You can proceed with the API call.",
          };
        }
        const nextAllowedAt = new Date(
          cached.lastCallAt.getTime() + this.RATE_LIMIT_MS,
        );
        return {
          canCall: false,
          lastCallAt: cached.lastCallAt,
          nextAllowedAt,
          remainingSeconds: cached.remainingSeconds,
          message: `Please wait ${cached.remainingSeconds} seconds.`,
        };
      }
    } catch (err) {
      this.logger.warn(
        `[Redis] Rate limit cache miss — falling back to DB: ${err.message}`,
      );
    }

    // DB fallback (cold start or Redis unavailable)
    const qb = this.apiSyncLogRepo
      .createQueryBuilder("log")
      .where("log.module = :module", { module: module.toUpperCase() })
      .orderBy("log.createdAt", "DESC")
      .limit(1);
    if (shelterId) qb.andWhere("log.shelterId = :shelterId", { shelterId });
    const lastLog = await qb.getOne();

    if (!lastLog)
      return {
        canCall: true,
        lastCallAt: null,
        nextAllowedAt: null,
        remainingSeconds: 0,
        message: "No previous API calls found. You can proceed.",
      };

    const lastCallTime = new Date(lastLog.createdAt).getTime();
    const timeDiff = Date.now() - lastCallTime;
    if (timeDiff >= this.RATE_LIMIT_MS)
      return {
        canCall: true,
        lastCallAt: new Date(lastCallTime),
        nextAllowedAt: null,
        remainingSeconds: 0,
        message: "You can proceed with the API call.",
      };

    const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
    return {
      canCall: false,
      lastCallAt: new Date(lastCallTime),
      nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS),
      remainingSeconds,
      message: `Please wait ${remainingSeconds} seconds.`,
    };
  }

  async getSyncStatus(shelterId?: string) {
    // Return cached status if fresh
    try {
      const cached = await this.redisLock.getCachedSyncStatus();
      if (cached) {
        this.logger.debug("[Redis] Serving sync status from cache");
        return cached;
      }
    } catch (err) {
      this.logger.warn(`[Redis] Status cache read failed: ${err.message}`);
    }

    const modules = ["ATTENDANCE", "DEPARTMENTS", "CLIENTS", "DEVICES"];
    const results = await Promise.all(
      modules.map(async (module) => {
        const rateLimit = await this.checkRateLimit(module, shelterId);
        const qb = this.apiSyncLogRepo
          .createQueryBuilder("log")
          .where("log.module = :module", { module })
          .orderBy("log.createdAt", "DESC")
          .limit(1);
        if (shelterId) qb.andWhere("log.shelterId = :shelterId", { shelterId });
        const lastLog = await qb.getOne();
        return {
          module,
          lastCallAt: rateLimit.lastCallAt,
          status: lastLog?.status || null,
          canCall: rateLimit.canCall,
          remainingSeconds: rateLimit.remainingSeconds,
        };
      }),
    );

    const payload = { modules: results };

    // Cache for 30 seconds
    try {
      await this.redisLock.cacheSyncStatus(payload, 30);
    } catch (err) {
      this.logger.warn(`[Redis] Status cache write failed: ${err.message}`);
    }

    return payload;
  }

  async getSyncLogs(filters: {
    page?: number;
    limit?: number;
    module?: string;
    shelterId?: string;
    status?: string;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const qb = this.apiSyncLogRepo
      .createQueryBuilder("log")
      .orderBy("log.createdAt", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    if (filters.module)
      qb.andWhere("log.module = :module", {
        module: filters.module.toUpperCase(),
      });
    if (filters.shelterId)
      qb.andWhere("log.shelterId = :shelterId", {
        shelterId: filters.shelterId,
      });
    if (filters.status)
      qb.andWhere("log.status = :status", {
        status: filters.status.toUpperCase(),
      });
    const [logs, total] = await qb.getManyAndCount();

    // Collect unique IDs to resolve names in bulk (2 queries total, not N)
    const shelterIds = [
      ...new Set(logs.map((l) => l.shelterId).filter(Boolean)),
    ] as string[];
    const userIds = [
      ...new Set(logs.map((l) => l.userId).filter(Boolean)),
    ] as string[];

    const shelterMap = new Map<
      string,
      { name: string; code?: string | null }
    >();
    if (shelterIds.length) {
      const shelters = await this.shelterRepo
        .createQueryBuilder("s")
        .select(["s.id", "s.name", "s.code"])
        .where("s.id IN (:...ids)", { ids: shelterIds })
        .getMany();
      shelters.forEach((s) =>
        shelterMap.set(s.id, { name: s.name, code: s.code }),
      );
    }

    const userMap = new Map<string, string>();
    if (userIds.length) {
      const users = await this.userRepo
        .createQueryBuilder("u")
        .select(["u.id", "u.name", "u.email"])
        .where("u.id IN (:...ids)", { ids: userIds })
        .getMany();
      users.forEach((u) => userMap.set(u.id, u.name || u.email || u.id));
    }

    const data = logs.map((log) => {
      const shelter = log.shelterId ? shelterMap.get(log.shelterId) : null;
      return {
        ...log,
        shelterName: shelter?.name ?? null,
        shelterCode: shelter?.code ?? null,
        userName: log.userId ? (userMap.get(log.userId) ?? null) : null,
      };
    });

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
