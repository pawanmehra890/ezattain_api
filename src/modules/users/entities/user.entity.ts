import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("staff_users")
export class StaffUser {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ type: "int" })
  staffUserId: number; // original 'id' field from YUNATT

  @Column({ nullable: true })
  enrollId?: string;

  @Column({ nullable: true })
  staffNumber?: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  idNumber?: string;

  @Column({ nullable: true })
  icCard?: string;

  @Column({ nullable: true })
  mobile?: string;

  @Column({ nullable: true })
  punchPwd?: string;

  @Column({ nullable: true, type: "int" })
  departmentId?: number;

  @Column({ nullable: true })
  staffTypeId?: string;

  @Column({ nullable: true })
  staffType?: string;

  @Column({ nullable: true })
  staffDate?: string;

  @Column({ nullable: true })
  staffDateStr?: string;

  @Column({ nullable: true, type: "int" })
  staffStatus?: number;

  @Column({ nullable: true })
  sex?: string;

  @Column({ nullable: true })
  stationId?: string;

  @Column({ nullable: true })
  station?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true })
  degreeId?: string;

  @Column({ nullable: true })
  degree?: string;

  @Column({ nullable: true })
  email?: string;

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

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true, name: "country_code", default: "+1" })
  countryCode?: string;

  @Column({ name: "is_phone_verified", type: "boolean", default: false })
  isPhoneVerified: boolean;

  @Column({ nullable: true, name: "whatsapp_number" })
  whatsappNumber?: string;

  @Column({ nullable: true, name: "whatsapp_country_code", default: "+1" })
  whatsappCountryCode?: string;

  @Column({ name: "is_whatsapp_verified", type: "boolean", default: false })
  isWhatsappVerified: boolean;

  @Column({ nullable: true })
  appLogin?: boolean;

  @Column({ nullable: true })
  punch?: boolean;

  @Column({ nullable: true })
  senior?: boolean;

  @Column({ nullable: true })
  admin?: boolean;

  @Column({ nullable: true })
  superAdmin?: boolean;

  @Column({ nullable: true })
  adminRemark?: string;

  @Column({ nullable: true })
  leave?: boolean;

  @Column({ nullable: true })
  leaveType?: string;

  @Column({ nullable: true })
  leaveDate?: string;

  @Column({ nullable: true })
  leaveDateStr?: string;

  @Column({ nullable: true })
  leaveReason?: string;

  @Column({ nullable: true, type: "text" })
  photo?: string;

  @Column({ nullable: true, type: "int" })
  customerId?: number;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive: boolean;

  @Column({ nullable: true })
  createdByEmployeeId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
