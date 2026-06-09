import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { SyncState } from "../../common/entities/sync-state.entity";

export const SYNC_TYPE_ATTENDANCE = "attendance";

@Injectable()
export class SyncStateService {
  constructor(
    @InjectRepository(SyncState)
    private readonly syncStateRepo: Repository<SyncState>,
  ) {}

  async getLastSyncTime(syncType: string): Promise<Date | null> {
    const row = await this.syncStateRepo.findOne({ where: { syncType } });
    return row?.lastSyncTime ?? null;
  }

  async resolveSyncRange(syncType: string): Promise<{
    startdate: string;
    enddate: string;
    startAt: Date;
    endAt: Date;
  }> {
    const endAt = new Date();
    const last = await this.getLastSyncTime(syncType);
    const startAt = last ?? new Date(endAt.getTime() - 24 * 60 * 60 * 1000);
    // Yunatt getCardRecord accepts YYYY-MM-DD only (not datetime)
    const nextDay = new Date(endAt);
    nextDay.setDate(nextDay.getDate() + 1);
    return {
      startAt,
      endAt,
      startdate: this.formatDate(startAt),
      enddate: this.formatDate(nextDay),
    };
  }

  async setLastSyncTime(syncType: string, time: Date): Promise<void> {
    const existing = await this.syncStateRepo.findOne({ where: { syncType } });
    if (existing) {
      existing.lastSyncTime = time;
      await this.syncStateRepo.save(existing);
      return;
    }
    await this.syncStateRepo.save(
      this.syncStateRepo.create({ syncType, lastSyncTime: time }),
    );
  }

  formatDate(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /** Normalize any input to YYYY-MM-DD for Yunatt sync APIs (no time component). */
  formatApiDate(value: string | Date): string {
    if (value instanceof Date) {
      return this.formatDate(value);
    }
    const datePart = value.trim().split(/[ T]/)[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      return datePart;
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return this.formatDate(parsed);
    }
    return datePart;
  }
}
