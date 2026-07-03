import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

export type CompanyRegistrationStatus =
  | "pending"
  | "approved"
  | "activated"
  | "rejected";

@Entity("company_registration_requests")
export class CompanyRegistrationRequest {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Index()
  @Column()
  email: string;

  @Column()
  mobileNumber: string;

  @Column({ nullable: true, name: "country_code", default: "+1" })
  countryCode?: string;

  @Column()
  companyName: string;

  @Column({ type: "text" })
  companyAddress: string;

  @Column()
  country: string;

  @Column()
  state: string;

  @Column()
  city: string;

  @Column({ default: "pending" })
  status: CompanyRegistrationStatus;

  @Column({ nullable: true })
  activationToken?: string;

  @Column({ type: "timestamptz", nullable: true })
  activationTokenExpiresAt?: Date;

  @Column({ type: "timestamptz", nullable: true })
  approvedAt?: Date;

  @Column({ nullable: true })
  approvedBy?: string;

  @Column({ type: "timestamptz", nullable: true })
  activatedAt?: Date;

  @Column({ nullable: true })
  authUserId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
