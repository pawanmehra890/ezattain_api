import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import Stripe from "stripe";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, MoreThan, IsNull, Repository } from "typeorm";
import { MemberPlan } from "./entities/member-plan.entity";
import { PlanSubscription } from "./entities/plan-subscription.entity";
import { PlanFeature } from "./entities/plan-feature.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateMemberPlanDto } from "./dto/create-member-plan.dto";
import { UpdateMemberPlanDto } from "./dto/update-member-plan.dto";
import { CreateSubscriptionDto } from "./dto/create-subscription.dto";
import { CreatePlanFeatureDto } from "./dto/create-plan-feature.dto";
import { CompanySubscribeDto } from "./dto/company-subscribe.dto";
import { CouponsService } from "../coupons/coupons.service";
import { SubscriptionPayment } from "./entities/subscription-payment.entity";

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
    @InjectRepository(SubscriptionPayment)
    private paymentRepo: Repository<SubscriptionPayment>,
    private dataSource: DataSource,
    private couponsService: CouponsService,
  ) { }

  // ── Plans ────────────────────────────────────────────────────────────────

  private normalizePlanPrices(plan: MemberPlan) {
    const monthlyPrice = Number(plan.monthlyPrice ?? plan.price ?? 0);
    const yearlyPrice = Number(plan.yearlyPrice ?? 0);
    return {
      ...plan,
      price: monthlyPrice,
      monthlyPrice,
      yearlyPrice,
    };
  }

  private applyPlanPrices(
    dto: Partial<CreateMemberPlanDto> & {
      price?: number;
      monthlyPrice?: number;
      yearlyPrice?: number;
    },
  ) {
    const monthlyPrice =
      dto.monthlyPrice !== undefined
        ? Number(dto.monthlyPrice)
        : dto.price !== undefined
          ? Number(dto.price)
          : undefined;
    const yearlyPrice =
      dto.yearlyPrice !== undefined ? Number(dto.yearlyPrice) : undefined;

    return {
      ...dto,
      ...(monthlyPrice !== undefined ? { monthlyPrice, price: monthlyPrice } : {}),
      ...(yearlyPrice !== undefined ? { yearlyPrice } : {}),
      ...(dto.billingInterval !== undefined
        ? { billingInterval: dto.billingInterval }
        : {}),
    };
  }

  async createPlan(dto: CreateMemberPlanDto) {
    const data = this.applyPlanPrices(dto);
    const plan = this.planRepo.create({
      ...data,
      monthlyPrice: data.monthlyPrice ?? 0,
      yearlyPrice: data.yearlyPrice ?? 0,
      price: data.monthlyPrice ?? 0,
      billingInterval: data.billingInterval ?? "monthly",
    });
    const saved = await this.planRepo.save(plan);
    return this.normalizePlanPrices(saved);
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
        return { ...this.normalizePlanPrices(p), subscribers };
      }),
    );
    return enriched;
  }

  async findActivePlansForCompany() {
    const plans = await this.planRepo.find({
      where: { isDeleted: false, isActive: true },
      order: { monthlyPrice: "ASC" },
    });
    return plans.map((p) => this.normalizePlanPrices(p));
  }

  async getCompanyPlan(companyId: string): Promise<MemberPlan | null> {
    const sub = await this.findCompanySubscriptionRecord(companyId);
    if (!sub?.planId) return null;
    if (sub.plan && !sub.plan.isDeleted) return sub.plan;
    return this.planRepo.findOne({
      where: { id: sub.planId, isDeleted: false },
    });
  }

  async findCompanySubscriptionRecord(userId: string) {
    const liveStatuses = In(["active", "trial"]);
    const todayStr = new Date().toISOString().split("T")[0];
    let sub = await this.subRepo.findOne({
      where: [
        { companyId: userId, isDeleted: false, status: liveStatuses, endDate: MoreThan(todayStr) },
        { companyId: userId, isDeleted: false, status: liveStatuses, endDate: IsNull() }
      ],
      order: { createdAt: "DESC" },
    });

    if (!sub) {
      const shelter = await this.shelterRepo.findOne({
        where: { companyId: userId, isDeleted: false },
        order: { createdAt: "ASC" },
      });
      if (shelter) {
        sub = await this.subRepo.findOne({
          where: { shelterId: shelter.id, isDeleted: false, status: liveStatuses },
          order: { createdAt: "DESC" },
        });
      }
    }

    if (!sub) {
      sub = await this.subRepo.findOne({
        where: { companyId: userId, isDeleted: false },
        order: { createdAt: "DESC" },
      });
    }

    return sub;
  }

  async getCompanySubscription(userId: string, role?: string, shelterId?: string) {
    let resolvedCompanyId = userId;

    // For staff: resolve the company from their assigned shelter
    if (role === "staff" && shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId, isDeleted: false },
      });
      if (shelter?.companyId) {
        resolvedCompanyId = shelter.companyId;
      }
    }

    const user = await this.userRepo.findOne({
      where: [
        { id: resolvedCompanyId, role: "company", isActive: true },
        { id: resolvedCompanyId, role: "staff", isActive: true },
      ],
    });
    if (!user)
      throw new ForbiddenException(
        "Only active company/staff accounts can view subscription",
      );

    const sub = await this.findCompanySubscriptionRecord(resolvedCompanyId);
    if (!sub) {
      return {
        hasPlan: user.hasPlan,
        planId: null,
        planName: null,
        status: null,
        startDate: null,
        billingInterval: null,
        features: [],
      };
    }

    // Load the plan with its features jsonb column
    const plan = sub.plan
      ? sub.plan
      : await this.planRepo.findOne({ where: { id: sub.planId, isDeleted: false } });

    const features = (plan?.features ?? []).map((f: any) => ({
      featureId: f.featureId ?? f.id ?? "",
      label: f.label ?? "",
      value: f.value ?? "",
      included: f.included ?? false,
    }));

    let status = sub.status;
    let hasPlan = user.hasPlan;

    if (sub.endDate) {
      const end = new Date(sub.endDate);
      const today = new Date();
      end.setHours(0, 0, 0, 0);
      today.setHours(0, 0, 0, 0);
      if (end < today) {
        status = "expired";
        hasPlan = false;
      }
    }

    return {
      hasPlan,
      planId: sub.planId,
      planName: sub.plan?.name ?? plan?.name ?? null,
      status,
      startDate: sub.startDate ?? null,
      endDate: sub.endDate ?? null,
      billingInterval: sub.billingInterval ?? null,
      clientCount: sub.clientCount ?? null,
      features: hasPlan ? features : [],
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

    let companyName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || "N/A";
    const registrations = await this.dataSource.query(
      `SELECT "companyName" FROM company_registration_requests WHERE "authUserId" = $1 LIMIT 1`,
      [userId],
    );
    if (registrations.length > 0 && registrations[0].companyName) {
      companyName = registrations[0].companyName;
    }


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
      price: sub.totalAmount ? Number(sub.totalAmount) : sub.plan ? Number(sub.plan.monthlyPrice ?? sub.plan.price) : null,
      unitPrice: sub.unitPrice ? Number(sub.unitPrice) : null,
      clientCount: sub.clientCount ?? null,
      totalAmount: sub.totalAmount ? Number(sub.totalAmount) : null,
      monthlyPrice: sub.plan ? Number(sub.plan.monthlyPrice ?? sub.plan.price) : null,
      yearlyPrice: sub.plan ? Number(sub.plan.yearlyPrice ?? 0) : null,
      billingInterval: sub.billingInterval ?? sub.plan?.billingInterval ?? null,
      yearCount: sub.yearCount ?? null,
      monthCount: sub.monthCount ?? null,
      status: sub.status,
      startDate: sub.startDate ?? null,
      endDate: sub.endDate ?? null,
      shelterName: sub.shelterName ?? null,
      companyName: companyName,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    }));
  }

  async calculateSubscriptionCost(userId: string, dto: CompanySubscribeDto) {
    const plan = await this.planRepo.findOne({
      where: { id: dto.planId, isDeleted: false, isActive: true },
    });
    if (!plan) throw new NotFoundException(`Active plan ${dto.planId} not found`);

    const normalized = this.normalizePlanPrices(plan);
    const monthlyPrice = Number(normalized.monthlyPrice);
    const yearlyPrice = Number(normalized.yearlyPrice);
    const clientCount = Math.max(1, Number(dto.clientCount) || 1);
    const yearCount = Math.max(1, Number(dto.yearCount) || 1);
    const monthCount = Math.min(6, Math.max(1, Number(dto.monthCount) || 1));
    const unitPrice =
      dto.billingInterval === "yearly" && yearlyPrice > 0
        ? yearlyPrice
        : monthlyPrice;
    let totalAmount =
      dto.billingInterval === "yearly"
        ? (yearlyPrice > 0 ? yearlyPrice * 12 : monthlyPrice * 12) * clientCount * yearCount
        : monthlyPrice * clientCount * monthCount;

    let discountAmount = 0;
    if (dto.couponCode) {
      const validateResult = await this.couponsService.validateCoupon(
        dto.couponCode,
        totalAmount,
        userId
      );
      discountAmount = validateResult.discountAmount;
      totalAmount = validateResult.payableAmount;
    }

    return {
      plan,
      unitPrice,
      totalAmount,
      discountAmount,
      clientCount,
      yearCount,
      monthCount,
    };
  }

  async createCheckoutSession(userId: string, dto: CompanySubscribeDto, origin: string) {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: "company", isActive: true },
    });
    if (!user) {
      throw new ForbiddenException(
        "Only active company accounts can subscribe to a plan",
      );
    }

    const cost = await this.calculateSubscriptionCost(userId, dto);

    if (cost.totalAmount <= 0) {
      return {
        checkoutUrl: null,
        totalAmount: 0,
        discountAmount: cost.discountAmount,
        payableAmount: 0,
      };
    }

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
      apiVersion: "2026-06-24.dahlia" as any,
    });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `${cost.plan.name} Subscription`,
              description: `${cost.clientCount} client(s) – ${
                dto.billingInterval === "yearly"
                  ? `${dto.yearCount ?? 1} year(s)`
                  : `${dto.monthCount ?? 1} month(s)`
              }`,
            },
            unit_amount: Math.round(cost.totalAmount * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId,
        planId: dto.planId!,
        billingInterval: dto.billingInterval,
        clientCount: String(cost.clientCount),
        yearCount: String(cost.yearCount ?? ""),
        monthCount: String(cost.monthCount ?? ""),
        couponCode: dto.couponCode || "",
      },
      success_url: `${origin}/company/select-plan?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/company/select-plan?payment_cancelled=1`,
    });

    return {
      checkoutUrl: session.url,
      totalAmount: cost.totalAmount,
      discountAmount: cost.discountAmount,
      payableAmount: cost.totalAmount,
    };
  }

  async subscribeCompany(userId: string, dto: CompanySubscribeDto) {
    const user = await this.userRepo.findOne({
      where: { id: userId, role: "company", isActive: true },
    });
    if (!user)
      throw new ForbiddenException(
        "Only active company accounts can subscribe to a plan",
      );

    // If only sessionId provided, pre-fill DTO from Stripe session metadata
    if (dto.sessionId && !dto.planId) {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
        apiVersion: "2026-06-24.dahlia" as any,
      });
      try {
        const session = await stripe.checkout.sessions.retrieve(dto.sessionId);
        if (session.metadata) {
          dto.planId = dto.planId || session.metadata.planId;
          dto.billingInterval = dto.billingInterval || (session.metadata.billingInterval as any);
          if (!dto.clientCount && session.metadata.clientCount) {
            dto.clientCount = Number(session.metadata.clientCount);
          }
          if (!dto.yearCount && session.metadata.yearCount) {
            dto.yearCount = Number(session.metadata.yearCount);
          }
          if (!dto.monthCount && session.metadata.monthCount) {
            dto.monthCount = Number(session.metadata.monthCount);
          }
          if (!dto.couponCode && session.metadata.couponCode) {
            dto.couponCode = session.metadata.couponCode;
          }
        }
      } catch (err) {
        throw new BadRequestException(`Failed to retrieve session metadata: ${err.message}`);
      }
    }

    if (!dto.planId) {
      throw new BadRequestException("planId is required");
    }

    const cost = await this.calculateSubscriptionCost(userId, dto as any);
    const { plan, unitPrice, totalAmount, discountAmount, clientCount, yearCount, monthCount } = cost;

    // Verify payment with Stripe if amount > 0
    if (totalAmount > 0) {
      if (!dto.sessionId && !dto.paymentIntentId) {
        throw new BadRequestException("Stripe Session ID or Payment Intent ID is required for paid plan");
      }

      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
        apiVersion: "2026-06-24.dahlia" as any,
      });

      try {
        if (dto.sessionId) {
          const session = await stripe.checkout.sessions.retrieve(dto.sessionId);
          if (session.payment_status !== "paid") {
            throw new BadRequestException(`Payment not completed. Status: ${session.payment_status}`);
          }
          const stripeAmount = session.amount_total ?? 0;
          const expectedAmountCents = Math.round(totalAmount * 100);
          if (Math.abs(stripeAmount - expectedAmountCents) > 1) {
            throw new BadRequestException("Payment amount mismatch with Stripe Session");
          }
        } else {
          const paymentIntent = await stripe.paymentIntents.retrieve(dto.paymentIntentId!);
          if (paymentIntent.status !== "succeeded") {
            throw new BadRequestException(`Payment status is ${paymentIntent.status}, expected succeeded`);
          }
          const stripeAmount = paymentIntent.amount;
          const expectedAmountCents = Math.round(totalAmount * 100);
          if (Math.abs(stripeAmount - expectedAmountCents) > 1) {
            throw new BadRequestException("Payment amount mismatch with Stripe");
          }
        }
      } catch (err) {
        throw new BadRequestException(`Payment verification failed: ${err.message}`);
      }
    }

    if (user.hasPlan) {
      const existing = await this.subRepo.findOne({
        where: { companyId: userId, isDeleted: false, status: In(["active", "trial"]) },
        order: { createdAt: "DESC" },
      });
      if (existing) {
        if (
          existing.planId === plan.id &&
          existing.billingInterval === dto.billingInterval &&
          existing.clientCount === clientCount &&
          (!existing.endDate || new Date(existing.endDate) >= new Date(new Date().setHours(0, 0, 0, 0)))
        ) {
          return {
            message: "Plan already selected",
            hasPlan: true,
            planId: existing.planId,
            planName: existing.plan?.name,
            billingInterval: existing.billingInterval,
            clientCount: existing.clientCount,
            unitPrice: Number(existing.unitPrice),
            totalAmount: Number(existing.totalAmount),
          };
        }

        // Cancel the existing live subscription to allow switching to the new configuration
        existing.status = "cancelled";
        await this.subRepo.save(existing);
      }
    }

    user.hasPlan = true;
    await this.userRepo.save(user);

    const shelter = await this.shelterRepo.findOne({
      where: { companyId: userId, isDeleted: false },
      order: { createdAt: "ASC" },
    });

    const startDate = new Date().toISOString().slice(0, 10);
    let endDate: string | undefined = undefined;
    if (dto.billingInterval === "yearly") {
      const end = new Date();
      end.setFullYear(end.getFullYear() + yearCount);
      endDate = end.toISOString().slice(0, 10);
    } else if (dto.billingInterval === "monthly") {
      const end = new Date();
      end.setMonth(end.getMonth() + monthCount);
      endDate = end.toISOString().slice(0, 10);
    }
    const subscription = await this.subRepo.save(
      this.subRepo.create({
        companyId: userId,
        shelterId: shelter?.id,
        shelterName: shelter?.name,
        planId: plan.id,
        status: "active",
        startDate,
        endDate,
        billingInterval: dto.billingInterval,
        clientCount,
        unitPrice,
        totalAmount,
        yearCount: dto.billingInterval === "yearly" ? yearCount : null,
        monthCount: dto.billingInterval === "monthly" ? monthCount : null,
        couponCode: dto.couponCode || undefined,
        discountAmount: discountAmount,
        paymentStatus: totalAmount > 0 ? "paid" : "free",
        paidAmount: totalAmount,
      }),
    );

    if (totalAmount > 0) {
      await this.paymentRepo.save(
        this.paymentRepo.create({
          subscriptionId: subscription.id,
          amount: totalAmount,
          paymentMode: (dto.sessionId || dto.paymentIntentId) ? "stripe" : "free",
          notes: dto.sessionId
            ? `Stripe Checkout Session ID: ${dto.sessionId}`
            : dto.paymentIntentId
              ? `Stripe Payment Intent ID: ${dto.paymentIntentId}`
              : "Free Plan",
          paymentDate: new Date(),
        })
      );
    }

    if (dto.couponCode) {
      await this.couponsService.useCoupon(
        dto.couponCode,
        totalAmount + discountAmount, // the original order amount
        userId,
        subscription.id
      );
    }

    return {
      message: "Plan subscribed successfully",
      hasPlan: true,
      planId: plan.id,
      planName: plan.name,
      billingInterval: dto.billingInterval,
      clientCount,
      unitPrice,
      totalAmount,
    };
  }

  async findOnePlan(id: string) {
    const plan = await this.planRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    return this.normalizePlanPrices(plan);
  }

  async updatePlan(id: string, dto: UpdateMemberPlanDto) {
    const plan = await this.planRepo.findOne({
      where: { id, isDeleted: false },
    });
    if (!plan) throw new NotFoundException(`Plan ${id} not found`);
    Object.assign(plan, this.applyPlanPrices(dto));
    const saved = await this.planRepo.save(plan);
    return this.normalizePlanPrices(saved);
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

    // When assigning to a company, check against the current live subscription.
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

        // Cancel the existing live subscription before creating the new one (upgrade or downgrade).
        current.status = "cancelled";
        await this.subRepo.save(current);
      }
    }

    const normalized = this.normalizePlanPrices(plan);
    const monthlyPrice = Number(normalized.monthlyPrice);
    const yearlyPrice = Number(normalized.yearlyPrice);

    const billingInterval = dto.billingInterval || "monthly";
    const clientCount = Math.max(1, Number(dto.clientCount) || 1);
    const yearCount = Math.max(1, Number(dto.yearCount) || 1);
    const monthCount = Math.min(6, Math.max(1, Number(dto.monthCount) || 1));

    const unitPrice =
      billingInterval === "yearly" && yearlyPrice > 0
        ? yearlyPrice
        : monthlyPrice;

    const totalAmount =
      billingInterval === "yearly"
        ? (yearlyPrice > 0 ? yearlyPrice * 12 : monthlyPrice * 12) * clientCount * yearCount
        : monthlyPrice * clientCount * monthCount;

    const startDate = dto.startDate || new Date().toISOString().slice(0, 10);
    let endDate = dto.endDate;
    if (!endDate) {
      if (billingInterval === "yearly") {
        const end = new Date(startDate);
        end.setFullYear(end.getFullYear() + yearCount);
        endDate = end.toISOString().slice(0, 10);
      } else if (billingInterval === "monthly") {
        const end = new Date(startDate);
        end.setMonth(end.getMonth() + monthCount);
        endDate = end.toISOString().slice(0, 10);
      }
    }

    let discountAmount = 0;
    let finalTotal = totalAmount;
    if (dto.couponCode) {
      const validateResult = await this.couponsService.validateCoupon(
        dto.couponCode,
        totalAmount,
        dto.companyId || dto.shelterId || "admin",
      );
      discountAmount = validateResult.discountAmount;
      finalTotal = validateResult.payableAmount;
    }

    // Plan is assigned to a company — keep shelterId null and persist the company link.
    const sub = this.subRepo.create({
      ...dto,
      startDate,
      endDate,
      billingInterval,
      clientCount,
      unitPrice,
      totalAmount: finalTotal,
      yearCount: billingInterval === "yearly" ? yearCount : null,
      monthCount: billingInterval === "monthly" ? monthCount : null,
      couponCode: dto.couponCode || undefined,
      discountAmount,
    });
    const saved = await this.subRepo.save(sub);

    if (dto.couponCode) {
      await this.couponsService.useCoupon(
        dto.couponCode,
        totalAmount,
        dto.companyId || dto.shelterId || "admin",
        saved.id,
      );
    }

    // Handle initial payment if provided
    const initialPaid = Math.max(0, Number(dto.paidAmount) || 0);
    if (initialPaid > 0 && dto.paymentMode) {
      await this.paymentRepo.save(
        this.paymentRepo.create({
          subscriptionId: saved.id,
          amount: initialPaid,
          paymentMode: dto.paymentMode,
          paymentDate: new Date(),
          notes: dto.paymentNotes,
        }),
      );
      const newPaymentStatus =
        initialPaid >= Number(finalTotal) ? "paid" : "partial";
      await this.subRepo.update(saved.id, {
        paidAmount: initialPaid,
        paymentStatus: newPaymentStatus,
      });
      saved.paidAmount = initialPaid;
      saved.paymentStatus = newPaymentStatus;
    }

    // Mark the company as having a plan so usage limits apply and it can't double-subscribe.
    if (dto.companyId) {
      await this.userRepo.update(
        { id: dto.companyId, role: "company" },
        { hasPlan: true },
      );
    }

    return saved;
  }

  async addPayment(
    subscriptionId: string,
    amount: number,
    paymentMode: string,
    notes?: string,
    paymentDate?: string,
  ) {
    const sub = await this.subRepo.findOne({ where: { id: subscriptionId, isDeleted: false } });
    if (!sub) throw new NotFoundException(`Subscription ${subscriptionId} not found`);

    const payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        subscriptionId,
        amount,
        paymentMode,
        paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
        notes,
      }),
    );

    // Recalculate total paid
    const allPayments = await this.paymentRepo.find({ where: { subscriptionId } });
    const totalPaid = allPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const newStatus = totalPaid >= Number(sub.totalAmount) ? "paid" : "partial";
    await this.subRepo.update(subscriptionId, { paidAmount: totalPaid, paymentStatus: newStatus });

    return { payment, totalPaid, paymentStatus: newStatus };
  }

  async getPaymentHistory(subscriptionId: string) {
    const sub = await this.subRepo.findOne({ where: { id: subscriptionId, isDeleted: false } });
    if (!sub) throw new NotFoundException(`Subscription ${subscriptionId} not found`);
    return this.paymentRepo.find({
      where: { subscriptionId },
      order: { paymentDate: "ASC" },
    });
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
      // Fallback: populate with AuthUser names first
      const companies = await this.userRepo.find({
        where: { id: In(Array.from(companyIds)) },
        select: ["id", "firstName", "lastName"],
      });
      for (const company of companies) {
        const name = [company.firstName, company.lastName].filter(Boolean).join(" ").trim();
        companyNameMap.set(company.id, name || "N/A");
      }

      // Override with actual companyName from company_registration_requests (authUserId FK)
      const idList = Array.from(companyIds).map((_, i) => `$${i + 1}`).join(", ");
      const registrations = await this.dataSource.query(
        `SELECT "authUserId", "companyName" FROM company_registration_requests WHERE "authUserId" IN (${idList})`,
        Array.from(companyIds),
      );
      for (const reg of registrations) {
        if (reg.authUserId && reg.companyName) {
          companyNameMap.set(reg.authUserId, reg.companyName);
        }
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
      (sum, p) => sum + Number(p.monthlyPrice ?? p.price) * (p as any).subscribers,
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
