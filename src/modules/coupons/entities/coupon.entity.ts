import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("coupons")
export class Coupon {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "code", type: "varchar", length: 255 })
  code: string;

  @Column({ name: "description", type: "text", nullable: true })
  description?: string | null;

  @Column({ name: "discount_type", type: "varchar", length: 50 })
  discountType: "flat" | "percentage";

  @Column({ name: "discount_value", type: "decimal", precision: 10, scale: 2 })
  discountValue: number;

  @Column({ name: "max_uses", type: "integer", nullable: true })
  maxUses?: number | null;

  @Column({ name: "used_count", type: "integer", default: 0 })
  usedCount: number;

  @Column({ name: "max_uses_per_user", type: "integer", nullable: true })
  maxUsesPerUser?: number | null;

  @Column({ name: "min_order_amount", type: "decimal", precision: 10, scale: 2, nullable: true })
  minOrderAmount?: number | null;

  @Column({ name: "start_date", type: "timestamptz", nullable: true })
  startDate?: Date | null;

  @Column({ name: "end_date", type: "timestamptz", nullable: true })
  endDate?: Date | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive: boolean;

  @Column({ name: "is_deleted", type: "boolean", default: false })
  isDeleted: boolean;

  @Index()
  @Column({ name: "company_id", type: "uuid", nullable: true })
  companyId?: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
