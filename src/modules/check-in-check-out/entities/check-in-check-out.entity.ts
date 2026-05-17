import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('check_in_check_out')
export class CheckInCheckOut {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  roomNumber: string;

  @Column()
  roomId: string;

  @Column()
  bedNumber: string;

  @Column({ type: 'int' })
  enrollId: number;

  @Column({ nullable: true })
  staffNumber?: string;

  @Column()
  userName: string;

  @Column({ nullable: true, type: 'int' })
  departmentId?: number;

  @Column({ nullable: true })
  email?: string;

  @Column({ nullable: true })
  phone?: string;

  @Column()
  action: string; // 'check-in' | 'check-out'

  @Column({ type: 'timestamptz' })
  attendanceTime: Date;

  @Column()
  shelterId: string;

  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
