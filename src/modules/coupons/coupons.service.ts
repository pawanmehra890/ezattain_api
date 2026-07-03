import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Coupon } from "./entities/coupon.entity";
import { CouponUsage } from "./entities/coupon-usage.entity";
import { CreateCouponDto } from "./dto/create-coupon.dto";
import { UpdateCouponDto } from "./dto/update-coupon.dto";

@Injectable()
export class CouponsService {
  constructor(
    @InjectRepository(Coupon)
    private readonly couponRepo: Repository<Coupon>,
    @InjectRepository(CouponUsage)
    private readonly couponUsageRepo: Repository<CouponUsage>,
  ) {}

  async create(dto: CreateCouponDto): Promise<Coupon> {
    const cleanCode = dto.code.trim().toUpperCase();

    // Check if code already exists (case-insensitive) for non-deleted coupons
    const existing = await this.couponRepo
      .createQueryBuilder("coupon")
      .where("LOWER(coupon.code) = LOWER(:code)", { code: cleanCode })
      .andWhere("coupon.isDeleted = :isDeleted", { isDeleted: false })
      .getOne();

    if (existing) {
      throw new BadRequestException(`Coupon code '${cleanCode}' already exists.`);
    }

    const coupon = this.couponRepo.create({
      ...dto,
      code: cleanCode,
      startDate: dto.startDate ? new Date(dto.startDate) : null,
      endDate: dto.endDate ? new Date(dto.endDate) : null,
    });

    return this.couponRepo.save(coupon);
  }

  async findAll(companyId?: string): Promise<Coupon[]> {
    const qb = this.couponRepo
      .createQueryBuilder("coupon")
      .where("coupon.isDeleted = :isDeleted", { isDeleted: false })
      .orderBy("coupon.createdAt", "DESC");

    if (companyId) {
      qb.andWhere("coupon.companyId = :companyId", { companyId });
    }

    return qb.getMany();
  }

  async findOne(id: string): Promise<Coupon> {
    const coupon = await this.couponRepo.findOne({
      where: { id, isDeleted: false },
    });

    if (!coupon) {
      throw new NotFoundException(`Coupon with ID '${id}' not found.`);
    }

    return coupon;
  }

  async update(id: string, dto: UpdateCouponDto): Promise<Coupon> {
    const coupon = await this.findOne(id);

    if (dto.code) {
      const cleanCode = dto.code.trim().toUpperCase();
      if (cleanCode !== coupon.code) {
        const existing = await this.couponRepo
          .createQueryBuilder("coupon")
          .where("LOWER(coupon.code) = LOWER(:code)", { code: cleanCode })
          .andWhere("coupon.id != :id", { id })
          .andWhere("coupon.isDeleted = :isDeleted", { isDeleted: false })
          .getOne();

        if (existing) {
          throw new BadRequestException(`Coupon code '${cleanCode}' already exists.`);
        }
        coupon.code = cleanCode;
      }
    }

    if (dto.description !== undefined) coupon.description = dto.description;
    if (dto.discountType !== undefined) coupon.discountType = dto.discountType;
    if (dto.discountValue !== undefined) coupon.discountValue = dto.discountValue;
    if (dto.maxUses !== undefined) coupon.maxUses = dto.maxUses;
    if (dto.maxUsesPerUser !== undefined) coupon.maxUsesPerUser = dto.maxUsesPerUser;
    if (dto.minOrderAmount !== undefined) coupon.minOrderAmount = dto.minOrderAmount;
    if (dto.startDate !== undefined) coupon.startDate = dto.startDate ? new Date(dto.startDate) : null;
    if (dto.endDate !== undefined) coupon.endDate = dto.endDate ? new Date(dto.endDate) : null;
    if (dto.isActive !== undefined) coupon.isActive = dto.isActive;
    if (dto.companyId !== undefined) coupon.companyId = dto.companyId;

    return this.couponRepo.save(coupon);
  }

  async remove(id: string): Promise<void> {
    const coupon = await this.findOne(id);
    coupon.isDeleted = true;
    await this.couponRepo.save(coupon);
  }

  /**
   * Validates a coupon against validation rules (orderAmount, dates, limits).
   * Throws BadRequestException or NotFoundException on validation failure.
   */
  async validateCoupon(
    code: string,
    orderAmount: number,
    userId: string,
  ): Promise<{ coupon: Coupon; discountAmount: number; payableAmount: number }> {
    const cleanCode = code.trim().toUpperCase();

    const coupon = await this.couponRepo
      .createQueryBuilder("coupon")
      .where("LOWER(coupon.code) = LOWER(:code)", { code: cleanCode })
      .andWhere("coupon.isDeleted = :isDeleted", { isDeleted: false })
      .getOne();

    if (!coupon) {
      throw new NotFoundException(`Coupon '${cleanCode}' not found.`);
    }

    if (!coupon.isActive) {
      throw new BadRequestException("Coupon is currently inactive.");
    }

    const now = new Date();
    if (coupon.startDate && now < new Date(coupon.startDate)) {
      throw new BadRequestException("Coupon is not active yet.");
    }

    if (coupon.endDate && now > new Date(coupon.endDate)) {
      throw new BadRequestException("Coupon has expired.");
    }

    if (coupon.maxUses !== null && coupon.maxUses !== undefined && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException("Coupon usage limit has been reached.");
    }

    if (
      coupon.minOrderAmount !== null &&
      coupon.minOrderAmount !== undefined &&
      Number(orderAmount) < Number(coupon.minOrderAmount)
    ) {
      throw new BadRequestException(
        `Minimum order amount of $${coupon.minOrderAmount} is required to use this coupon.`,
      );
    }

    if (coupon.maxUsesPerUser !== null && coupon.maxUsesPerUser !== undefined) {
      const userUsageCount = await this.couponUsageRepo.count({
        where: { couponId: coupon.id, userId },
      });

      if (userUsageCount >= coupon.maxUsesPerUser) {
        throw new BadRequestException("You have reached your usage limit for this coupon.");
      }
    }

    // Calculate discount amount
    let discountAmount = 0;
    if (coupon.discountType === "percentage") {
      discountAmount = (Number(orderAmount) * Number(coupon.discountValue)) / 100;
    } else {
      discountAmount = Number(coupon.discountValue);
    }

    // Discount cannot exceed the order amount
    discountAmount = Math.min(discountAmount, Number(orderAmount));
    discountAmount = Math.round((discountAmount + Number.EPSILON) * 100) / 100; // round to 2 decimals

    const payableAmount = Math.max(0, Number(orderAmount) - discountAmount);

    return {
      coupon,
      discountAmount,
      payableAmount: Math.round((payableAmount + Number.EPSILON) * 100) / 100,
    };
  }

  /**
   * Records usage of a coupon under a transactional lock to prevent race conditions.
   */
  async useCoupon(
    code: string,
    orderAmount: number,
    userId: string,
    orderId?: string,
  ): Promise<CouponUsage> {
    return this.couponRepo.manager.transaction(async (transactionalEntityManager) => {
      // 1. Run all standard validation rules first
      const { coupon, discountAmount } = await this.validateCoupon(
        code,
        orderAmount,
        userId,
      );

      // 2. Fetch the coupon for update (locking the row inside transactional manager)
      const lockedCoupon = await transactionalEntityManager
        .createQueryBuilder(Coupon, "coupon")
        .setLock("pessimistic_write")
        .where("coupon.id = :id", { id: coupon.id })
        .getOne();

      if (!lockedCoupon) {
        throw new NotFoundException("Coupon not found during lock.");
      }

      // Re-verify limit under lock
      if (
        lockedCoupon.maxUses !== null &&
        lockedCoupon.maxUses !== undefined &&
        lockedCoupon.usedCount >= lockedCoupon.maxUses
      ) {
        throw new BadRequestException("Coupon usage limit has been reached.");
      }

      // Increment used count
      lockedCoupon.usedCount += 1;
      await transactionalEntityManager.save(lockedCoupon);

      // 3. Create usage record
      const usage = this.couponUsageRepo.create({
        couponId: lockedCoupon.id,
        userId,
        discountAmount,
        orderId: orderId || null,
      });

      return transactionalEntityManager.save(usage);
    });
  }
}
