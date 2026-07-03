import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ApiSyncLog } from "../entities/api-sync-log.entity";
import { Reflector } from "@nestjs/core";

// Decorator to mark routes that need rate limiting
export const API_RATE_LIMIT_KEY = "apiRateLimit";
export const ApiRateLimit = (module: string) => {
  return (target: any, key?: string, descriptor?: PropertyDescriptor) => {
    Reflect.defineMetadata(
      API_RATE_LIMIT_KEY,
      module,
      descriptor?.value || target,
    );
    return descriptor || target;
  };
};

@Injectable()
export class ApiRateLimitGuard implements CanActivate {
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectRepository(ApiSyncLog)
    private apiSyncLogRepo: Repository<ApiSyncLog>,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // const module = this.reflector.get<string>(API_RATE_LIMIT_KEY, context.getHandler());

    // if (!module) {
    //   return true;
    // }

    // const request = context.switchToHttp().getRequest();
    // const shelterId = request.user?.shelterId || request.query?.shelterId || request.body?.shelterId;

    // const query: any = { module };
    // if (shelterId) {
    //   query.shelterId = shelterId;
    // }

    // const lastLog = await this.apiSyncLogRepo.findOne({
    //   where: query,
    //   order: { createdAt: 'DESC' },
    // });

    // if (lastLog) {
    //   const lastCallTime = new Date(lastLog.createdAt).getTime();
    //   const currentTime = Date.now();
    //   const timeDiff = currentTime - lastCallTime;

    //   if (timeDiff < this.RATE_LIMIT_MS) {
    //     const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
    //     throw new HttpException(
    //       {
    //         statusCode: HttpStatus.TOO_MANY_REQUESTS,
    //         message: `Previous request in queue, please wait ${Math.ceil(remainingSeconds / 60)} min`,
    //         error: 'Too Many Requests',
    //         lastCallAt: lastLog.createdAt,
    //         nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS),
    //         remainingSeconds,
    //         module,
    //       },
    //       HttpStatus.TOO_MANY_REQUESTS,
    //     );
    //   }
    // }

    return true;
  }
}
