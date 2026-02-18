import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';

@Injectable()
export class ApiSyncService {
  // Rate limit: 2 minutes (in milliseconds)
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
  ) {}

  // Check if API can be called (not rate limited)
  async checkRateLimit(module: string, facilityId?: string): Promise<{
    canCall: boolean;
    lastCallAt: Date | null;
    nextAllowedAt: Date | null;
    remainingSeconds: number;
    message: string;
  }> {
    const query: any = { module: module.toUpperCase() };
    if (facilityId) {
      if (Types.ObjectId.isValid(facilityId)) {
        query.facilityId = new Types.ObjectId(facilityId);
      } else {
        query.facilityId = facilityId;
      }
    }

    const lastLog = await this.apiSyncLogModel
      .findOne(query)
      .sort({ createdAt: -1 })
      .lean()
      .exec() as any;

    if (!lastLog) {
      return {
        canCall: true,
        lastCallAt: null,
        nextAllowedAt: null,
        remainingSeconds: 0,
        message: 'No previous API calls found. You can proceed.',
      };
    }

    const lastCallTime = new Date(lastLog.createdAt).getTime();
    const currentTime = Date.now();
    const timeDiff = currentTime - lastCallTime;

    if (timeDiff >= this.RATE_LIMIT_MS) {
      return {
        canCall: true,
        lastCallAt: new Date(lastCallTime),
        nextAllowedAt: null,
        remainingSeconds: 0,
        message: 'You can proceed with the API call.',
      };
    }

    const remainingMs = this.RATE_LIMIT_MS - timeDiff;
    const remainingSeconds = Math.ceil(remainingMs / 1000);

    return {
      canCall: false,
      lastCallAt: new Date(lastCallTime),
      nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS),
      remainingSeconds,
      message: `Please wait ${remainingSeconds} seconds before making another ${module} API call.`,
    };
  }

  // Get sync status for all modules
  async getSyncStatus(facilityId?: string): Promise<{
    modules: {
      module: string;
      lastCallAt: Date | null;
      status: string | null;
      canCall: boolean;
      remainingSeconds: number;
    }[];
  }> {
    const modules = ['ATTENDANCE', 'DEPARTMENTS', 'CLIENTS', 'DEVICES'];
    const results = await Promise.all(
      modules.map(async (module) => {
        const rateLimit = await this.checkRateLimit(module, facilityId);
        
        // Get last log for status
        const query: any = { module };
        if (facilityId) {
          if (Types.ObjectId.isValid(facilityId)) {
            query.facilityId = new Types.ObjectId(facilityId);
          } else {
            query.facilityId = facilityId;
          }
        }
        
        const lastLog = await this.apiSyncLogModel
          .findOne(query)
          .sort({ createdAt: -1 })
          .lean()
          .exec();

        return {
          module,
          lastCallAt: rateLimit.lastCallAt,
          status: lastLog?.status || null,
          canCall: rateLimit.canCall,
          remainingSeconds: rateLimit.remainingSeconds,
        };
      })
    );

    return { modules: results };
  }

  // Get sync logs with pagination
  async getSyncLogs(filters: {
    page?: number;
    limit?: number;
    module?: string;
    facilityId?: string;
    status?: string;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    const query: any = {};
    
    if (filters.module) {
      query.module = filters.module.toUpperCase();
    }
    
    if (filters.facilityId) {
      if (Types.ObjectId.isValid(filters.facilityId)) {
        query.facilityId = new Types.ObjectId(filters.facilityId);
      } else {
        query.facilityId = filters.facilityId;
      }
    }
    
    if (filters.status) {
      query.status = filters.status.toUpperCase();
    }

    const [logs, total] = await Promise.all([
      this.apiSyncLogModel
        .find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      this.apiSyncLogModel.countDocuments(query).exec(),
    ]);

    return {
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
