import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('device_delete_logs')
export class DeviceDeleteLog {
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

  @Column({ nullable: true })
  modelname?: string;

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

  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @Column({ name: 'deleted_by' })
  deletedBy: string;

  @CreateDateColumn()
  createdAt: Date;
}
