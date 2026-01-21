import { Injectable, CanActivate, ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ApiSyncLog, ApiSyncLogDocument } from '../entities/api-sync-log.entity';
import { Reflector } from '@nestjs/core';

// Decorator to mark routes that need rate limiting
export const API_RATE_LIMIT_KEY = 'apiRateLimit';
export const ApiRateLimit = (module: string) => {
  return (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata(API_RATE_LIMIT_KEY, module, descriptor?.value || target);
    return descriptor || target;
  };
};

@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  // Rate limit: 2 minutes (in milliseconds)
  private readonly RATE_LIMIT_MS = 2 * 60 * 1000;

  constructor(
    @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Get the module from decorator metadata
    const module = this.reflector.get<string>(API_RATE_LIMIT_KEY, context.getHandler());
    
    // If no @ApiRateLimit decorator, allow the request
    if (!module) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const shelterId = request.user?.shelterId || request.query?.shelterId || request.body?.shelterId;

    // Check last API call for this module
    const query: any = { module };
    if (shelterId) {
      query.shelterId = shelterId;
    }

    const lastLog = await this.apiSyncLogModel
      .findOne(query)
      .sort({ createdAt: -1 })
      .lean()
      .exec() as any;

    if (lastLog) {
      const lastCallTime = new Date(lastLog.createdAt).getTime();
      const currentTime = Date.now();
      const timeDiff = currentTime - lastCallTime;

      if (timeDiff < this.RATE_LIMIT_MS) {
        const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
        throw new HttpException(
          {
            statusCode: HttpStatus.TOO_MANY_REQUESTS,
            message: `Please wait ${remainingSeconds} seconds before making another ${module} API call. Last call was ${Math.floor(timeDiff / 1000)} seconds ago.`,
            error: 'Too Many Requests',
            lastCallAt: lastLog.createdAt,
            nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS),
            remainingSeconds,
            module,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    return true;
  }
}
