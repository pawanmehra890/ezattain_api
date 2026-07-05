import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, FindOptionsWhere } from "typeorm";
import { AuditLog } from "./entities/audit-log.entity";

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepo: Repository<AuditLog>,
  ) {}

  async create(data: Partial<AuditLog>): Promise<AuditLog> {
    const auditLog = this.auditLogRepo.create(data);
    return this.auditLogRepo.save(auditLog);
  }

  async findAll(
    page: number = 1,
    limit: number = 20,
    filters?: {
      userId?: string;
      module?: string;
      action?: string;
      startDate?: string;
      endDate?: string;
    },
  ) {
    const queryBuilder = this.auditLogRepo.createQueryBuilder("auditLog");

    if (filters) {
      if (filters.userId) {
        queryBuilder.andWhere("auditLog.userId = :userId", { userId: filters.userId });
      }
      if (filters.module) {
        queryBuilder.andWhere("auditLog.module = :module", { module: filters.module });
      }
      if (filters.action) {
        queryBuilder.andWhere("auditLog.action = :action", { action: filters.action });
      }
      if (filters.startDate) {
        queryBuilder.andWhere("auditLog.createdAt >= :startDate", { startDate: filters.startDate });
      }
      if (filters.endDate) {
        queryBuilder.andWhere("auditLog.createdAt <= :endDate", { endDate: filters.endDate });
      }
    }

    queryBuilder.orderBy("auditLog.createdAt", "DESC");
    queryBuilder.skip((page - 1) * limit);
    queryBuilder.take(limit);

    const [items, total] = await queryBuilder.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<AuditLog | null> {
    return this.auditLogRepo.findOne({ where: { id } });
  }
}
