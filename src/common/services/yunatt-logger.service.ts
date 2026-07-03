import { Injectable, Logger, Optional } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ApiSyncLog } from "../entities/api-sync-log.entity";
import { Shelter } from "../../modules/shelters/entities/shelter.entity";

export interface YunattLogData {
  module: string;
  shelterId?: string;
  companyId?: string;
  userId?: string;
  url: string;
  startTime: Date;
  endTime: Date;
  durationMs: number;
  status: "SUCCESS" | "FAILURE";
  statusCode?: number;
  recordsCount?: number;
  errorMessage?: string;
  /** Query params extracted from the URL (apiToken redacted) */
  requestPayload?: Record<string, any>;
  /** Yunatt response body (rows capped to 5 to save space) */
  responseBody?: Record<string, any>;
  metadata?: Record<string, any>;
}

/** Parse URL query params into an object, redacting apiToken */
export function parseRequestPayload(url: string): Record<string, any> {
  try {
    const u = new URL(url);
    const params: Record<string, any> = {};
    u.searchParams.forEach((val, key) => {
      params[key] = key === "apiToken" ? "[REDACTED]" : val;
    });
    return params;
  } catch {
    return { raw: url };
  }
}

/** Trim Yunatt response: keep meta fields, cap rows preview to 5 */
export function trimResponseBody(data: any): Record<string, any> {
  if (!data || typeof data !== "object") return { raw: String(data) };
  const trimmed: Record<string, any> = {
    result: data.result,
    errCode: data.errCode,
    msg: data.msg,
  };
  if (data.data) {
    if (Array.isArray(data.data)) {
      trimmed.dataCount = data.data.length;
      trimmed.dataPreview = data.data;
    } else if (typeof data.data === "object") {
      trimmed.total = data.data.total;
      trimmed.rowCount = data.data.rows?.length ?? 0;
      trimmed.rowsPreview = data.data.rows ?? [];
    } else {
      trimmed.data = data.data;
    }
  }
  return trimmed;
}

@Injectable()
export class YunattLoggerService {
  private readonly logger = new Logger(YunattLoggerService.name);
  /** shelterId → companyId cache to avoid repeated lookups during page-by-page syncs */
  private readonly shelterCompanyCache = new Map<string, string | undefined>();

  constructor(
    @InjectRepository(ApiSyncLog)
    private readonly apiSyncLogRepo: Repository<ApiSyncLog>,
    @Optional()
    @InjectRepository(Shelter)
    private readonly shelterRepo?: Repository<Shelter>,
  ) {}

  /** Resolve a shelter's companyId (cached). Returns undefined if unavailable. */
  private async resolveCompanyId(
    shelterId?: string,
  ): Promise<string | undefined> {
    if (!shelterId || !this.shelterRepo) return undefined;
    if (this.shelterCompanyCache.has(shelterId)) {
      return this.shelterCompanyCache.get(shelterId);
    }
    try {
      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
        select: ["id", "companyId"],
      });
      this.shelterCompanyCache.set(shelterId, shelter?.companyId);
      return shelter?.companyId;
    } catch {
      return undefined;
    }
  }

  async log(data: YunattLogData): Promise<void> {
    try {
      const companyId =
        data.companyId ?? (await this.resolveCompanyId(data.shelterId));
      await this.apiSyncLogRepo.save(
        this.apiSyncLogRepo.create({
          module: data.module.toUpperCase(),
          shelterId: data.shelterId,
          companyId,
          userId: data.userId,
          url: data.url,
          startTime: data.startTime,
          endTime: data.endTime,
          durationMs: data.durationMs,
          status: data.status,
          statusCode: data.statusCode,
          recordsCount: data.recordsCount,
          errorMessage: data.errorMessage,
          requestPayload: data.requestPayload,
          responseBody: data.responseBody,
          metadata: data.metadata,
        }),
      );
    } catch (e) {
      this.logger.error(`[YunattLogger] Failed to save sync log: ${e.message}`);
    }
  }
}
