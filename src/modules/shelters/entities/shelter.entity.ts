import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { AuthUser } from "../../auth/entities/auth-user.entity";

@Entity("shelters")
@Index("idx_shelters_company_code", ["companyId", "code"], {
  unique: true,
  where: '"code" IS NOT NULL',
})
export class Shelter {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  name: string;

  /** Assigned when admin sets token + customerId (sequential across all facilities). */
  @Column({ nullable: true })
  code?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true, name: "country_code", default: "+1" })
  countryCode?: string;

  @Column({ nullable: true })
  state?: string;

  @Column({ nullable: true })
  country?: string;

  @Column({ nullable: true })
  token?: string;

  @Column({ nullable: true })
  customerId?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ nullable: true })
  password?: string;

  @Column({ default: "shelter" })
  role: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDeleted: boolean;

  @Column({ nullable: true })
  logo?: string;

  @Column({ nullable: true })
  profileLogo?: string;

  @Column({ nullable: true })
  fromEmail?: string;

  @Column({ nullable: true })
  fromName?: string;

  @Index({ unique: true })
  @Column({ unique: true, nullable: true })
  dhsid?: string;

  @Column({ nullable: true })
  zipCode?: string;

  @Column({ nullable: true })
  billingEmail?: string;

  @Column({ nullable: true })
  organisationId?: string;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ nullable: true })
  mobileNumber?: string;

  @Column({ nullable: true, name: "mobile_country_code", default: "+1" })
  mobileCountryCode?: string;

  @Column({ nullable: true, default: "America/New_York" })
  timezone?: string;

  @Column({
    nullable: true,
    name: "attendance_timezone",
    default: "America/New_York",
  })
  attendanceTimezone?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @ManyToOne(() => AuthUser, {
    nullable: true,
    onDelete: "SET NULL",
    eager: false,
  })
  @JoinColumn({ name: "company_id" })
  company?: AuthUser;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
