import { BadRequestException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Device } from "../devices/entities/device.entity";
import { Client } from "../clients/entities/client.entity";
import { Room } from "../rooms/entities/room.entity";
import { MemberPlansService } from "./member-plans.service";
import {
  parsePlanResourceLimits,
  getResourceDisplayName,
} from "./plan-limits.parser";
import {
  CompanyPlanLimitsResponse,
  PlanResourceKey,
  PlanResourceLimits,
  PlanResourceUsage,
} from "./plan-limits.types";

@Injectable()
export class PlanLimitsService {
  constructor(
    private readonly memberPlansService: MemberPlansService,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
    @InjectRepository(Device)
    private readonly deviceRepo: Repository<Device>,
    @InjectRepository(Client)
    private readonly clientRepo: Repository<Client>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
  ) {}

  private async getCompanyPlan(companyId: string) {
    return this.memberPlansService.getCompanyPlan(companyId);
  }

  async getLimitsForCompany(
    companyId: string,
  ): Promise<CompanyPlanLimitsResponse> {
    const plan = await this.getCompanyPlan(companyId);
    const limits = parsePlanResourceLimits(plan?.features as any[]);

    const sub = await this.memberPlansService.findCompanySubscriptionRecord(companyId);
    if (sub?.clientCount != null) {
      limits['clients'] = sub.clientCount;
    }

    const usage = await this.getUsage(companyId);

    const remaining = (Object.keys(limits) as PlanResourceKey[]).reduce(
      (acc, key) => {
        const limit = limits[key];
        acc[key] = limit == null ? null : Math.max(0, limit - usage[key]);
        return acc;
      },
      {} as Record<PlanResourceKey, number | null>,
    );

    return {
      planId: plan?.id ?? null,
      planName: plan?.name ?? null,
      limits,
      usage,
      remaining,
    };
  }

  async getUsage(companyId: string): Promise<PlanResourceUsage> {
    const [facilities, devices, clients, rooms] = await Promise.all([
      this.shelterRepo.count({ where: { companyId, isDeleted: false } }),
      this.deviceRepo
        .createQueryBuilder("d")
        .leftJoin(Shelter, "s", 's.id::text = d."shelterId"')
        .where("(d.company_id = :companyId OR s.company_id = :companyId)", {
          companyId,
        })
        .getCount(),
      this.clientRepo
        .createQueryBuilder("c")
        .leftJoin(Shelter, "s", 's.id::text = c."shelterId"')
        .where("c.isActive = :active", { active: true })
        .andWhere(
          "(c.company_id = :companyId OR s.company_id::text = :companyId)",
          { companyId },
        )
        .getCount(),
      this.roomRepo
        .createQueryBuilder("r")
        .leftJoin(Shelter, "s", 's.id::text = r."shelterId"')
        .where('r."deletedAt" IS NULL')
        .andWhere(
          "(r.company_id = :companyId OR s.company_id::text = :companyId)",
          { companyId },
        )
        .getCount(),
    ]);

    return { facilities, devices, clients, rooms };
  }

  async assertCanAdd(
    companyId: string | undefined,
    resource: PlanResourceKey,
    addCount = 1,
  ): Promise<void> {
    if (!companyId) return;

    const plan = await this.getCompanyPlan(companyId);
    if (!plan) return;

    const limits = parsePlanResourceLimits(plan.features as any[]);
    
    const sub = await this.memberPlansService.findCompanySubscriptionRecord(companyId);
    if (sub?.clientCount != null) {
      limits['clients'] = sub.clientCount;
    }

    const limit = limits[resource];
    if (limit == null) return;

    const usage = await this.getUsage(companyId);
    const current = usage[resource];
    if (current + addCount > limit) {
      const name = getResourceDisplayName(resource);
      throw new BadRequestException(
        `Your ${plan.name} plan allows up to ${limit} ${name}. You currently have ${current}. Upgrade your plan to add more.`,
      );
    }
  }

  buildRemainingFromLimits(
    limits: PlanResourceLimits,
    usage: PlanResourceUsage,
  ) {
    return (Object.keys(limits) as PlanResourceKey[]).reduce(
      (acc, key) => {
        const limit = limits[key];
        acc[key] = limit == null ? null : Math.max(0, limit - usage[key]);
        return acc;
      },
      {} as Record<PlanResourceKey, number | null>,
    );
  }
}
