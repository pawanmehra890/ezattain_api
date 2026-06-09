import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { AuthUser } from "../../auth/entities/auth-user.entity";

@Entity("devices")
@Index(["series", "shelterId"], { unique: true })
export class Device {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  series: string;

  @Column({ type: "int" })
  type: number;

  @Column()
  name: string;

  @Column({ type: "jsonb", default: [] })
  departmentIds: number[];

  @Column({ type: "jsonb", nullable: true })
  staffIds?: number[];

  @Column({ type: "jsonb", nullable: true })
  spstaffIds?: number[];

  @Column({ nullable: true })
  modelname?: string;

  @Column({ nullable: true })
  ip?: string;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true, type: "int" })
  customerId?: number;

  @Column({ nullable: true })
  location?: string;

  @Column({ nullable: true })
  machineType?: string;

  @Column({ nullable: true })
  machineFor?: string;

  @Column()
  shelterId: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column({ name: "delete_request", type: "smallint", default: 0 })
  deleteRequest: number;

  @ManyToOne(() => AuthUser, {
    nullable: true,
    onDelete: "SET NULL",
    eager: false,
  })
  @JoinColumn({ name: "company_id" })
  company?: AuthUser;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
