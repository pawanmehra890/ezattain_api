import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  Index,
} from 'typeorm';

@Entity('attendance')
@Unique('uq_attendance_attendance_id', ['attendanceId'])
@Index('idx_attendance_shelter_id', ['shelterId'])
@Index('idx_attendance_series', ['series'])
export class Attendance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'bigint' })
  attendanceId: number; // renamed from 'id' to avoid PK conflict; uses bigint to accommodate timestamp-based IDs

  @Column({ type: 'int' })
  staffId: number;

  @Column()
  staffNumber: string;

  @Column({ type: 'int' })
  enrollId: number;

  @Column()
  staffName: string;

  @Column({ type: 'int', default: 0 })
  type: number;

  @Column({ nullable: true })
  supplementId?: string;

  @Column({ nullable: true, type: 'bigint' })
  arriveTime?: number;

  @Column({ nullable: true })
  arriveTimeStr?: string;

  @Column({ nullable: true })
  series?: string;

  @Column({ type: 'int', default: 1 })
  mode: number;

  @Column({ type: 'int', default: 0 })
  inout: number;

  @Column({ type: 'int', default: 0 })
  event: number;

  @Column({ nullable: true })
  checkpointId?: string;

  @Column({ nullable: true })
  longitude?: string;

  @Column({ nullable: true })
  latitude?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true, type: 'int' })
  customerId?: number;

  @Column({ nullable: true, type: 'text' })
  logimage?: string;

  @Column({ type: 'float', default: 0 })
  temperature: number;

  @Column({ nullable: true })
  temperatureFah?: string;

  @Column({ nullable: true, type: 'int' })
  deptId?: number;

  @Column({ nullable: true })
  deptName?: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @Column({ nullable: true, default: 'automatic' })
  source?: string;

  @Column({ nullable: true })
  roomNumber?: string;

  @Column({ nullable: true })
  bedNumber?: string;

  @Column({ nullable: true })
  createdByType?: string;

  @Column({ nullable: true })
  createdById?: string;

  @Column({ nullable: true })
  createdByName?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
