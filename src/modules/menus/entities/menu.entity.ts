import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToOne,
} from "typeorm";
import { PlanFeature } from "../../member-plans/entities/plan-feature.entity";

export enum AccessType {
  PUBLIC = "Public",
  PRIVATE = "Private",
  ADMIN = "Admin",
}

@Entity("menus")
export class Menu {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @OneToOne(() => PlanFeature, feature => feature.menu, { eager: true })
  planFeature?: PlanFeature;

  @Index({ unique: true })
  @Column()
  menuCode: string;

  @Column()
  menuLabel: string;

  @Column()
  menuSlug: string;

  @Column({ nullable: true })
  menuIcon: string;

  @Column({
    type: 'varchar',
    default: AccessType.ADMIN,
  })
  accessType: AccessType;

  @Index()
  @Column({ default: "0" })
  parentId: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  order: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
