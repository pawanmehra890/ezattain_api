import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MemberPlan } from './entities/member-plan.entity';
import { PlanSubscription } from './entities/plan-subscription.entity';
import { CreateMemberPlanDto } from './dto/create-member-plan.dto';
import { UpdateMemberPlanDto } from './dto/update-member-plan.dto';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';

@Injectable()
export class MemberPlansService {
  constructor(
    @InjectRepository(MemberPlan)
    private planRepo: Repository<MemberPlan>,
    @InjectRepository(PlanSubscription)
    private subRepo: Repository<PlanSubscription>,
  ) {}

  // ── Plans ────────────────────────────────────────────────────────────────

  async createPlan(dto: CreateMemberPlanDto) {
    const plan = this.planRepo.create(dto);
    return this.planRepo.save(plan);
  }

  async findAllPlans() {
    const plans = await this.planRepo.find({
      where: { isDeleted: false },
      order: { createdAt: 'ASC' },
    });
    // attach subscriber count
    const enriched = await Promise.all(
      plans.map(async (p) => {
        const subscribers = await this.subRepo.count({ where: { planId: p.id, isDeleted: false as boolean } });
        return { ...p, subscribers };
      }),
    );
    return enriched;
  }

  async findOnePlan(id: string) {
    const plan = await this.planRepo.findOne({ where: { id, isDeleted: false } });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return plan;
  }

  async updatePlan(id: string, dto: UpdateMemberPlanDto) {
    const plan = await this.findOnePlan(id);
    Object.assign(plan, dto);
    return this.planRepo.save(plan);
  }

  async deletePlan(id: string) {
    const plan = await this.findOnePlan(id);
    plan.isDeleted = true;
    plan.isActive = false;
    await this.planRepo.save(plan);
    return { message: 'Plan deleted' };
  }

  // ── Subscriptions ────────────────────────────────────────────────────────

  async createSubscription(dto: CreateSubscriptionDto) {
    await this.findOnePlan(dto.planId); // validate plan exists
    const startDate = dto.startDate || new Date().toISOString().slice(0, 10);
    const sub = this.subRepo.create({ ...dto, startDate });
    return this.subRepo.save(sub);
  }

  async findAllSubscriptions() {
    return this.subRepo.find({
      where: { isDeleted: false },
      order: { createdAt: 'DESC' },
    });
  }

  async updateSubscription(id: string, dto: Partial<CreateSubscriptionDto> & { status?: string }) {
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
    return { message: 'Subscription deleted' };
  }

  // ── Dashboard stats ──────────────────────────────────────────────────────

  async getStats() {
    const plans = await this.findAllPlans();
    const subs = await this.subRepo.find({ where: { isDeleted: false } });
    const totalMRR = plans.reduce((sum, p) => sum + Number(p.price) * (p as any).subscribers, 0);
    const totalSubscribers = subs.length;
    const activePlans = plans.filter((p) => p.isActive).length;
    const avgRevPerUser = totalSubscribers > 0 ? Math.round(totalMRR / totalSubscribers) : 0;
    return { totalMRR, totalSubscribers, activePlans, avgRevPerUser };
  }
}
