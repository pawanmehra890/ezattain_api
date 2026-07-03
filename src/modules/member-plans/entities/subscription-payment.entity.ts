import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { PlanSubscription } from "./plan-subscription.entity";

@Entity("subscription_payments")
export class SubscriptionPayment {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ type: "uuid" })
  subscriptionId: string;

  @ManyToOne(() => PlanSubscription, { onDelete: "CASCADE" })
  @JoinColumn({ name: "subscriptionId" })
  subscription: PlanSubscription;

  @Column("numeric", { precision: 10, scale: 2 })
  amount: number;

  @Column({ default: "cash" })
  paymentMode: string;

  @Column({ type: "timestamp", default: () => "now()" })
  paymentDate: Date;

  @Column({ nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt: Date;
}
