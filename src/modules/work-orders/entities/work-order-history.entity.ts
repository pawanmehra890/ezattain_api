import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("work_order_histories")
export class WorkOrderHistory {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  workOrderId: string;

  @Column()
  shelterId: string;

  @Column({ nullable: true })
  fromStatus?: string;

  @Column()
  toStatus: string;

  @Column({ nullable: true, type: "text" })
  note?: string;

  @Column({ type: "timestamptz", default: () => "CURRENT_TIMESTAMP" })
  changedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
