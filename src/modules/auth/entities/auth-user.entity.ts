import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from "typeorm";
import { Shelter } from "../../shelters/entities/shelter.entity";
import { Department } from "../../departments/entities/department.entity";
import { Device } from "../../devices/entities/device.entity";

@Entity("auth_users")
export class AuthUser {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column()
  email: string;

  @Column()
  password: string;

  @Column({ default: "user" })
  role: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: true })
  mfaEnabled: boolean;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ nullable: true })
  mobileNumber?: string;

  @Column({ nullable: true, name: "country_code", default: "+1" })
  countryCode?: string;

  @Column({ nullable: true, type: "text" })
  profilePicture?: string;

  // Custom role name assigned by admin (references roles.name)
  @Column({ nullable: true })
  customRole?: string;

  @Column({ nullable: true, default: "America/New_York" })
  timezone?: string;

  /** Company accounts: true once a subscription plan has been selected */
  @Column({ name: "has_plan", default: false })
  hasPlan: boolean;

  /** Auth user id of the admin who invited this employee */
  @Column({ name: "parent_id", type: "uuid", nullable: true })
  parentId?: string;

  /** Employee invitation lifecycle: pending | otp_sent | submitted | verified | rejected */
  @Column({ name: "invitation_status", length: 20, nullable: true })
  invitationStatus?: string;

  @Index({ unique: true })
  @Column({ name: "invitation_token", length: 255, nullable: true })
  invitationToken?: string;

  @Column({ name: "mobile_verified", default: false })
  mobileVerified: boolean;

  @Column({ name: "is_phone_verified", type: "boolean", default: false })
  isPhoneVerified: boolean;

  @Column({ nullable: true, name: "whatsapp_number" })
  whatsappNumber?: string;

  @Column({ nullable: true, name: "whatsapp_country_code", default: "+1" })
  whatsappCountryCode?: string;

  @Column({ name: "is_whatsapp_verified", type: "boolean", default: false })
  isWhatsappVerified: boolean;

  @Column({ name: "is_email_verified", type: "boolean", default: false })
  isEmailVerified: boolean;

  @Column({
    name: "email_verification_token",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  emailVerificationToken?: string | null;

  @Column({
    name: "email_verification_expires_at",
    type: "timestamptz",
    nullable: true,
  })
  emailVerificationExpiresAt?: Date | null;

  @Column({ length: 100, nullable: true })
  country?: string;

  @Column({ length: 100, nullable: true })
  state?: string;

  @Column({ length: 100, nullable: true })
  city?: string;

  @Column({ type: "text", nullable: true })
  address?: string;

  @Column({ length: 20, nullable: true })
  zipcode?: string;

  @Column({ name: "rejection_reason", type: "text", nullable: true })
  rejectionReason?: string;

  @Column({ name: "activated_at", type: "timestamptz", nullable: true })
  activatedAt?: Date;

  @Column({ nullable: true })
  department?: string;

  @Column({ nullable: true, type: "int" })
  sex?: number;

  @Column({ name: "is_deleted", default: false })
  isDeleted: boolean;

  /** Employment status: active | inactive | deleted */
  @Column({ default: "active" })
  status: string;

  /** True when created via email invitation flow (shown on Invited tab) */
  @Column({ name: "is_invited", default: false })
  isInvited: boolean;

  @OneToMany(() => Shelter, (shelter) => shelter.company, { lazy: true })
  shelters?: Shelter[];

  @OneToMany(() => Department, (department) => department.company, {
    lazy: true,
  })
  departments?: Department[];

  @OneToMany(() => Device, (device) => device.company, { lazy: true })
  devices?: Device[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
