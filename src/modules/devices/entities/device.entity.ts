import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('devices')
@Index(['series', 'shelterId'], { unique: true })
export class Device {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  series: string;

  @Column({ type: 'int' })
  type: number;

  @Column()
  name: string;

  @Column({ type: 'jsonb', default: [] })
  departmentIds: number[];

  @Column({ type: 'jsonb', nullable: true })
  staffIds?: number[];

  @Column({ type: 'jsonb', nullable: true })
  spstaffIds?: number[];

  @Column({ nullable: true })
  modelname?: string;

  @Column({ nullable: true })
  ip?: string;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true, type: 'int' })
  customerId?: number;

  @Column({ nullable: true })
  location?: string;

  @Column({ nullable: true })
  machineType?: string;

  @Column({ nullable: true })
  machineFor?: string;

  @Column()
  shelterId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
