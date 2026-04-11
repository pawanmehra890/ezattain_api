import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('login_otp_logs')
export class LoginOtpLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  otp?: string;

  @Column()
  email: string;

  @Column()
  role: string;

  @Column({ nullable: true })
  userId?: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true })
  employeeId?: string;

  @Column({ nullable: true })
  shelterCode?: string;

  @Column({ nullable: true })
  shelterName?: string;

  @Column({ nullable: true })
  logo?: string;

  @Column({ nullable: true })
  profileLogo?: string;

  @Column({ nullable: true })
  profilePicture?: string;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  verifiedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
