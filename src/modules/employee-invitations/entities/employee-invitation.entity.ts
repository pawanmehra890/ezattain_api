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

  @Column({ name: 'first_name', length: 100, nullable: true })
  firstName?: string;

  @Column({ name: 'last_name', length: 100, nullable: true })
  lastName?: string;

  @Column({ name: 'invited_email', length: 255, nullable: true })
  invitedEmail?: string;

  @Column({ length: 30, nullable: true })
  mobile?: string;

  @Column({ name: 'country_code', length: 10, nullable: true, default: '+1' })
  countryCode?: string;

  @Column({ name: 'mobile_verified', default: false })
  mobileVerified: boolean;

  @Column({ length: 100, nullable: true })
  country?: string;

  @Column({ length: 100, nullable: true })
  state?: string;

  @Column({ length: 100, nullable: true })
  city?: string;

  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ length: 20, nullable: true })
  zipcode?: string;

  @Column({ length: 255, nullable: true })
  password?: string;

  @Index({ unique: true })
  @Column({ length: 255, nullable: true })
  token?: string;

  @Column({ length: 20, default: 'pending', nullable: true })
  status?: string;

  @Column({ name: 'shelter_id', type: 'uuid', nullable: true })
  shelterId?: string;

  @Column({ name: 'company_id', type: 'uuid', nullable: true })
  companyId?: string;

  @Column({ length: 50, default: 'staff', nullable: true })
  role?: string;

  @Column({ name: 'facility_id', type: 'uuid', nullable: true })
  facilityId?: string;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
