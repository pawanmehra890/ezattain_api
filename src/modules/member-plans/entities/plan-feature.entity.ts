import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from "typeorm";
import { Menu } from "../../menus/entities/menu.entity";

@Entity("plan_features")
export class PlanFeature {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ nullable: true, type: 'uuid' })
  menuId?: string;

  @OneToOne(() => Menu, menu => menu.planFeature)
  @JoinColumn({ name: "menuId" })
  menu?: Menu;

  @Column({ unique: true })
  name: string;

  @Column({ nullable: true })
  description?: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
