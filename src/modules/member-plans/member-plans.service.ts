import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { MemberPlan } from "./entities/member-plan.entity";
import { PlanSubscription } from "./entities/plan-subscription.entity";
import { PlanFeature } from "./entities/plan-feature.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateMemberPlanDto } from "./dto/create-member-plan.dto";
import { UpdateMemberPlanDto } from "./dto/update-member-plan.dto";
import { CreateSubscriptionDto } from "./dto/create-subscription.dto";
import { CreatePlanFeatureDto } from "./dto/create-plan-feature.dto";

@Injectable()
export class MemberPlansService {
  constructor(
    @InjectRepository(MemberPlan)
    private planRepo: Repository<MemberPlan>,
    @InjectRepository(PlanSubscription)
    private subRepo: Repository<PlanSubscription>,
    @InjectRepository(PlanFeature)
    private featureRepo: Repository<PlanFeature>,
    @InjectRepository(AuthUser)
    private userRepo: Repository<AuthUser>,
    @InjectRepository(Shelter)
    private shelterRepo: Repository<Shelter>,
  ) {}

  // ── Plans ────────────────────────────────────────────────────────────────

  async createPlan(dto: CreateMemberPlanDto) {
    const plan = this.planRepo.create(dto);
    const saved = await this.planRepo.save(plan);
    return { ...saved, price: Number(saved.price) };
  }

  async findAllPlans() {
    const plans = await this.planRepo.find({
      where: { isDeleted: false },
      order: { createdAt: "ASC" },
    });
    // attach subscriber count
    const enriched = await Promise.all(
      plans.map(async (p) => {
        const subscribers = await this.subRepo.count({
          where: { planId: p.id, isDeleted: false as boolean },
        });
        return { ...p, price: Number(p.price), subscribers };
      }),
    );
    return enriched;
  }

  async findActivePlansForCompany() {
    const plans = await this.planRepo.find({
      where: { isDeleted: false, isActive: true },
      order: { price: "ASC" },
    });
    return plans.map((p) => ({ ...p, price: Number(p.price) }));
  }

  async getCompanyPlan(companyId: string): Promise<MemberPlan | null> {
    const sub = await this.findCompanySubscriptionRecord(companyId);
    if (!sub?.planId) return null;
    if (sub.plan && !sub.plan.isDeleted) return sub.plan;
    return this.planRepo.findOne({
      where: { id: sub.planId, isDeleted: false },
    });
  }

  private async findCompanySubscriptionRecord(userId: string) {
    let sub = await this.subRepo.findOne({
      where: { companyId: userId, isDeleted: false },
      order: { createdAt: "DESC" },
    });

    if (!sub) {
      const shelter = await this.shelterRepo.findOne({
        where: { companyId: userId, isDeleted: false },
        order: { createdAt: "ASC" },
      });
      if (shelter) {
        sub = await this.subRepo.findOne({
          where: { shelterId: shelter.id, isDeleted: false },
          order: { createdAt: "DESC" },
        });
      }
    }

    return sub;
  }

  async getCompanySubscription(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: "company", isActive: true },
    });
    if (!user)
      throw new ForbiddenException(
        "Only active company accounts can view subscription",
      );

    const sub = await this.findCompanySubscriptionRecord(userId);
    if (!sub) {
      return {
        hasPlan: user.hasPlan,
        planId: null,
        planName: null,
        status: null,
        startDate: null,
      };
    }

    return {
      hasPlan: user.hasPlan,
      planId: sub.planId,
      planName: sub.plan?.name ?? null,
      status: sub.status,
      startDate: sub.startDate ?? null,
    };
  }

  async getCompanySubscriptionHistory(userId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: "company", isActive: true },
    });
    if (!user)
      throw new ForbiddenException(
        "Only active company accounts can view subscription history",
      );

    let subs = await this.subRepo.find({
      where: { companyId: userId },
      relations: ["plan"],
      order: { createdAt: "DESC" },
    });

    if (subs.length === 0) {
      const shelters = await this.shelterRepo.find({
        where: { companyId: userId, isDeleted: false },
      });
      const shelterIds = shelters.map((s) => s.id);
      if (shelterIds.length > 0) {
        subs = await this.subRepo.find({
          where: shelterIds.map((shelterId) => ({ shelterId })),
          relations: ["plan"],
          order: { createdAt: "DESC" },
        });
      }
    }

    return subs.map((sub) => ({
      id: sub.id,
      planId: sub.planId,
      planName: sub.plan?.name ?? null,
      price: sub.plan ? Number(sub.plan.price) : null,
      billingInterval: sub.plan?.billingInterval ?? null,
      status: sub.status,
      startDate: sub.startDate ?? null,
      endDate: sub.endDate ?? null,
      shelterName: sub.shelterName ?? null,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    }));
  }

  async subscribeCompany(userId: string, planId: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: "company", isActive: true },
    });
    if (!user)
      throw new ForbiddenException(
        "Only active company accounts can subscribe to a plan",
      );

    const plan = await this.planRepo.findOne({
      where: { id: planId, isDeleted: false, isActive: true },
    });
    if (!plan) throw new NotFoundException(`Active plan ${planId} not found`);

    if (user.hasPlan) {
      const existing = await this.findCompanySubscriptionRecord(userId);
      return {
        message: "Plan already selected",
        hasPlan: true,
        planId: existing?.planId ?? planId,
        planName: existing?.plan?.name,
      };
    }

    user.hasPlan = true;
    await this.userRepo.save(user);

    const shelter = await this.shelterRepo.findOne({
      where: { companyId: userId, isDeleted: false },
      order: { createdAt: "ASC" },
    });

    const startDate = new Date().toISOString().slice(0, 10);
    await this.subRepo.save(
      this.subRepo.create({
        companyId: userId,
        shelterId: shelter?.id,
        shelterName: shelter?.name,
        planId: plan.id,
        status: "trial",
        startDate,
      }),
    );

    return {
      message: "Plan subscribed successfully",
      hasPlan: true,
      planId: plan.id,
      planName: plan.name,
    };
  }

  async findOnePlan(id: string) {
    const plan = await this.planRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return { ...plan, price: Number(plan.price) };
  }

  async updatePlan(id: string, dto: UpdateMemberPlanDto) {
    const plan = await this.planRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    Object.assign(plan, dto);
    const saved = await this.planRepo.save(plan);
    return { ...saved, price: Number(saved.price) };
  }

  async deletePlan(id: string) {
    const plan = await this.findOnePlan(id);
    plan.isDeleted = true;
    plan.isActive = false;
    await this.planRepo.save(plan);
    return { message: "Plan deleted" };
  }

  // ── Subscriptions ────────────────────────────────────────────────────────

  async createSubscription(dto: CreateSubscriptionDto) {
    const plan = await this.findOnePlan(dto.planId); // validate plan exists (price coerced to number)

    // When assigning to a company, enforce same-plan / no-downgrade rules against the current live subscription.
    if (dto.companyId) {
      const current = await this.subRepo.findOne({
        where: {
          companyId: dto.companyId,
          status: In(["active", "trial"]),
          isDeleted: false,
        },
        order: { createdAt: "DESC" },
      });

      if (current) {
        if (current.planId === dto.planId) {
          throw new ConflictException(
            "This company already has an active subscription to this plan.",
          );
        }

        const currentPlan =
          current.plan ??
          (await this.planRepo.findOne({ where: { id: current.planId } }));
        const currentPrice = Number(currentPlan?.price ?? 0);
        const newPrice = Number(plan.price ?? 0);

        if (newPrice < currentPrice) {
          throw new ConflictException(
            `Cannot downgrade. The company is already on the "${currentPlan?.name ?? "current"}" plan ($${currentPrice}). Only upgrades to a higher-priced plan are allowed.`,
          );
        }

        // Upgrade — cancel the existing live subscription before creating the new one.
        current.status = "cancelled";
        await this.subRepo.save(current);
      }
    }

    const startDate = dto.startDate || new Date().toISOString().slice(0, 10);
    // Plan is assigned to a company — keep shelterId null and persist the company link.
    const sub = this.subRepo.create({ ...dto, startDate });
    const saved = await this.subRepo.save(sub);

    // Mark the company as having a plan so usage limits apply and it can't double-subscribe.
    if (dto.companyId) {
      await this.userRepo.update(
        { id: dto.companyId, role: "company" },
        { hasPlan: true },
      );
    }

    return saved;
  }

  async findAllSubscriptions() {
    const subs = await this.subRepo.find({
      where: { isDeleted: false },
      order: { createdAt: "DESC" },
    });

    const companyIds = new Set<string>();
    const shelterIds = new Set<string>();

    for (const sub of subs) {
      if (sub.companyId) {
        companyIds.add(sub.companyId);
      } else if (sub.shelterId) {
        shelterIds.add(sub.shelterId);
      }
    }

    const shelterCompanyMap = new Map<string, string>();
    if (shelterIds.size > 0) {
      const shelters = await this.shelterRepo.find({
        where: { id: In(Array.from(shelterIds)) },
        select: ["id", "companyId"],
      });
      for (const shelter of shelters) {
        if (shelter.companyId) {
          shelterCompanyMap.set(shelter.id, shelter.companyId);
          companyIds.add(shelter.companyId);
        }
      }
    }

    const companyNameMap = new Map<string, string>();
    if (companyIds.size > 0) {
      const companies = await this.userRepo.find({
        where: { id: In(Array.from(companyIds)) },
        select: ["id", "firstName", "lastName"],
      });
      for (const company of companies) {
        const name = [company.firstName, company.lastName].filter(Boolean).join(" ").trim();
        companyNameMap.set(company.id, name || "N/A");
      }
    }

    return subs.map((sub) => {
      const effectiveCompanyId =
        sub.companyId ||
        (sub.shelterId ? shelterCompanyMap.get(sub.shelterId) : undefined);
      const companyName = effectiveCompanyId
        ? companyNameMap.get(effectiveCompanyId)
        : null;
      return {
        ...sub,
        companyName: companyName || "N/A",
      };
    });
  }

  async updateSubscription(
    id: string,
    dto: Partial<CreateSubscriptionDto> & { status?: string },
  ) {
    const sub = await this.subRepo.findOne({ where: { id, isDeleted: false } });
    if (!sub) throw new NotFoundException(`Subscription ${id} not found`);
    Object.assign(sub, dto);
    return this.subRepo.save(sub);
  }

  async deleteSubscription(id: string) {
    const sub = await this.subRepo.findOne({ where: { id, isDeleted: false } });
    if (!sub) throw new NotFoundException(`Subscription ${id} not found`);
    sub.isDeleted = true;
    await this.subRepo.save(sub);
    return { message: "Subscription deleted" };
  }

  // ── Dashboard stats ──────────────────────────────────────────────────────

  async getStats() {
    const plans = await this.findAllPlans();
    const subs = await this.subRepo.find({ where: { isDeleted: false } });
    const totalMRR = plans.reduce(
      (sum, p) => sum + Number(p.price) * (p as any).subscribers,
      0,
    );
    const totalSubscribers = subs.length;
    const activePlans = plans.filter((p) => p.isActive).length;
    const avgRevPerUser =
      totalSubscribers > 0 ? Math.round(totalMRR / totalSubscribers) : 0;
    return { totalMRR, totalSubscribers, activePlans, avgRevPerUser };
  }

  // ── Master Feature CRUD ──────────────────────────────────────────────────

  async createFeature(dto: CreatePlanFeatureDto) {
    const existing = await this.featureRepo.findOne({
      where: { name: dto.name, isDeleted: false },
    });
    if (existing)
      throw new ConflictException(`Feature "${dto.name}" already exists`);
    const feature = this.featureRepo.create(dto);
    return this.featureRepo.save(feature);
  }

  async findAllFeatures() {
    return this.featureRepo.find({
      where: { isDeleted: false },
      order: { createdAt: "ASC" },
    });
  }

  async updateFeature(id: string, dto: Partial<CreatePlanFeatureDto>) {
    const feature = await this.featureRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!feature) throw new NotFoundException(`Feature ${id} not found`);
    Object.assign(feature, dto);
    return this.featureRepo.save(feature);
  }

  async deleteFeature(id: string) {
    const feature = await this.featureRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!feature) throw new NotFoundException(`Feature ${id} not found`);
    feature.isDeleted = true;
    feature.isActive = false;
    await this.featureRepo.save(feature);
    return { message: "Feature deleted" };
  }
}
