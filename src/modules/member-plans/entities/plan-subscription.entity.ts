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

  @Column({ type: "date", nullable: true })
  startDate?: string;

  @Column({ type: "date", nullable: true })
  endDate?: string;

  @Column({ default: false })
  isDeleted: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
