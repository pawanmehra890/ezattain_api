import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('employees')
@Index(['phone', 'countryCode', 'shelterId'], { unique: true })
export class Employee {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  fullName: string;

  @Index({ unique: true })
  @Column({ unique: true })
  email: string;

  @Column()
  phone: string;

  @Column({ nullable: true, name: 'country_code', default: '+1' })
  countryCode?: string;

  @Column({ nullable: true })
  department?: string;

  @Column({ nullable: true, type: 'text' })
  profilePicture?: string;

  @Column({ nullable: true, type: 'int' })
  sex?: number;

    @Column({ nullable: true })
  shelterId: string;

  /** Company that owns this employee's shelter (denormalised for fast company-scoped queries) */
  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @Column({ default: 'active' })
  status: string;

  @Column({ nullable: true })
  password?: string;

  @Column({ default: 'staff' })
  role: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  // Role assigned by the shelter (maps to a Role entity name)
  @Column({ nullable: true })
  customRole?: string;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ nullable: true })
  mobileNumber?: string;

  @Column({ nullable: true, name: 'mobile_country_code', default: '+1' })
  mobileCountryCode?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
