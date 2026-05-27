import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('employee_invitations')
export class EmployeeInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'first_name' })
  firstName: string;

  @Column({ name: 'last_name' })
  lastName: string;

  @Index()
  @Column({ name: 'invited_email' })
  invitedEmail: string;

  @Column({ nullable: true })
  mobile?: string;

  @Column({ nullable: true, name: 'country_code', default: '+1' })
  countryCode?: string;

  @Column({ name: 'mobile_verified', default: false })
  mobileVerified: boolean;

  @Column({ nullable: true })
  country?: string;

  @Column({ nullable: true })
  state?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ nullable: true, type: 'text' })
  address?: string;

  @Column({ nullable: true })
  zipcode?: string;

  @Column({ nullable: true })
  password?: string;

  @Index({ unique: true })
  @Column()
  token: string;

  @Column({ default: 'pending' })
  status: string;

  @Index()
  @Column({ name: 'shelter_id', nullable: true })
  shelterId?: string;

  @Index()
  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
