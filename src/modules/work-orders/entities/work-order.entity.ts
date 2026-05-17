import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('work_orders')
export class WorkOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true, unique: true })
  workOrderNumber?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ nullable: true })
  firstName: string;

  @Column({ nullable: true })
  lastName: string;

  @Column()
  title: string;

  @Column({ nullable: true, type: 'int' })
  floor?: number;

  @Column({ nullable: true })
  roomNo?: string;

  @Column({ nullable: true })
  bedNo?: string;

  @Column()
  priorityLevel: string;

  @Column({ nullable: true })
  categoryId?: string;

  @Column({ type: 'timestamptz' })
  requestDate: Date;

  @Column({ nullable: true, type: 'text' })
  description?: string;

  @Column({ nullable: true })
  workCompletedBy?: string;

  @Column({ nullable: true, type: 'timestamptz' })
  completedDate?: Date;

  @Column({ default: false })
  completedWorkInspected: boolean;

  @Column({ nullable: true, type: 'timestamptz' })
  completedWorkInspectedDate?: Date;

  @Column()
  shelterId: string;

  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @Column({ default: 'pending' })
  status: string;

  @Column({ nullable: true })
  createdBy?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
