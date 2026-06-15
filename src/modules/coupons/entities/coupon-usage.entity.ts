import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("coupon_usages")
export class CouponUsage {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "coupon_id", type: "uuid" })
  couponId: string;

  @Index()
  @Column({ name: "user_id", type: "uuid" })
  userId: string;

  @Column({ name: "discount_amount", type: "decimal", precision: 10, scale: 2 })
  discountAmount: number;

  @Column({ name: "order_id", type: "varchar", length: 255, nullable: true })
  orderId?: string | null;

  @CreateDateColumn({ name: "used_at", type: "timestamptz" })
  usedAt: Date;
}
