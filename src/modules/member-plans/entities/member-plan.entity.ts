import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("member_plans")
export class MemberPlan {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description?: string;

  @Column("decimal", { precision: 10, scale: 2, default: 0 })
  price: number;

  @Column("decimal", { precision: 10, scale: 2, default: 0 })
  monthlyPrice: number;

  @Column("decimal", { precision: 10, scale: 2, default: 0 })
  yearlyPrice: number;

  @Column({ default: "monthly" })
  billingInterval: string;

  @Column({ default: false })
  isPopular: boolean;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  @Column("jsonb", { default: [] })
  features: { label: string; included: boolean }[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
