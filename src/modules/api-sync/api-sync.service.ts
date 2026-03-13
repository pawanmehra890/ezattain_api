import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';

@Injectable()
export class ApiSyncService {
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000;

  constructor(
    @InjectRepository(ApiSyncLog) private apiSyncLogRepo: Repository<ApiSyncLog>,
  ) {}

  async checkRateLimit(module: string, shelterId?: string) {
    const qb = this.apiSyncLogRepo.createQueryBuilder('log')
      .where('log.module = :module', { module: module.toUpperCase() })
      .orderBy('log.createdAt', 'DESC').limit(1);
    if (shelterId) qb.andWhere('log.shelterId = :shelterId', { shelterId });
    const lastLog = await qb.getOne();

    if (!lastLog) return { canCall: true, lastCallAt: null, nextAllowedAt: null, remainingSeconds: 0, message: 'No previous API calls found. You can proceed.' };

    const lastCallTime = new Date(lastLog.createdAt).getTime();
    const timeDiff = Date.now() - lastCallTime;
    if (timeDiff >= this.RATE_LIMIT_MS) return { canCall: true, lastCallAt: new Date(lastCallTime), nextAllowedAt: null, remainingSeconds: 0, message: 'You can proceed with the API call.' };

    const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
    return { canCall: false, lastCallAt: new Date(lastCallTime), nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS), remainingSeconds, message: `Please wait ${remainingSeconds} seconds.` };
  }

  async getSyncStatus(shelterId?: string) {
    const modules = ['ATTENDANCE', 'DEPARTMENTS', 'CLIENTS', 'DEVICES'];
    const results = await Promise.all(modules.map(async (module) => {
      const rateLimit = await this.checkRateLimit(module, shelterId);
      const qb = this.apiSyncLogRepo.createQueryBuilder('log')
        .where('log.module = :module', { module })
        .orderBy('log.createdAt', 'DESC').limit(1);
      if (shelterId) qb.andWhere('log.shelterId = :shelterId', { shelterId });
      const lastLog = await qb.getOne();
      return { module, lastCallAt: rateLimit.lastCallAt, status: lastLog?.status || null, canCall: rateLimit.canCall, remainingSeconds: rateLimit.remainingSeconds };
    }));
    return { modules: results };
  }

  async getSyncLogs(filters: { page?: number; limit?: number; module?: string; shelterId?: string; status?: string }) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const qb = this.apiSyncLogRepo.createQueryBuilder('log').orderBy('log.createdAt', 'DESC').skip((page - 1) * limit).take(limit);
    if (filters.module) qb.andWhere('log.module = :module', { module: filters.module.toUpperCase() });
    if (filters.shelterId) qb.andWhere('log.shelterId = :shelterId', { shelterId: filters.shelterId });
    if (filters.status) qb.andWhere('log.status = :status', { status: filters.status.toUpperCase() });
    const [data, total] = await qb.getManyAndCount();
    return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }
}
