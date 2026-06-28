import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { MemberPlan } from "./member-plan.entity";

export type SubscriptionStatus =
  | "active"
  | "trial"
  | "past_due"
  | "expired"
  | "cancelled";

@Entity("plan_subscriptions")
export class PlanSubscription {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true })
  shelterName?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column()
  planId: string;

  @ManyToOne(() => MemberPlan, { eager: true })
  @JoinColumn({ name: "planId" })
  plan: MemberPlan;

  @Column({ default: "active" })
  status: SubscriptionStatus;

  @Column({ default: "monthly" })
  billingInterval: string;

  @Column({ type: "int", default: 1 })
  clientCount: number;

  @Column("decimal", { precision: 10, scale: 2, default: 0 })
  unitPrice: number;

  @Column("decimal", { precision: 10, scale: 2, default: 0 })
  totalAmount: number;

  @Column({ type: "date", nullable: true })
  startDate?: string;

  @Column({ type: "int", nullable: true })
  yearCount?: number | null;

  @Column({ type: "int", nullable: true })
  monthCount?: number | null;

  @Column({ type: "date", nullable: true })
  endDate?: string;

  @Column({ nullable: true })
  couponCode?: string;

  @Column("numeric", { precision: 10, scale: 2, default: 0 })
  discountAmount: number;

  @Column({ default: "unpaid" })
  paymentStatus: string;

  @Column("numeric", { precision: 10, scale: 2, default: 0 })
  paidAmount: number;

  @Column({ default: false })
  isDeleted: boolean;

  @Column({ default: false })
  notified7DaysBefore: boolean;

  @Column({ default: false })
  notified3DaysBefore: boolean;

  @Column({ default: false })
  notified0Days: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
