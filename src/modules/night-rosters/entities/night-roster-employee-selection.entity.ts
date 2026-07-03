import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("night_roster_employee_selections")
export class NightRosterEmployeeSelection {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "company_id", type: "uuid" })
  companyId: string;

  @Index()
  @Column({ name: "shelter_id", type: "uuid", nullable: true })
  shelterId?: string | null;

  @Index()
  @Column({ name: "employee_id", type: "uuid" })
  employeeId: string;

  @Column({ name: "employee_name", type: "text", nullable: true })
  employeeName?: string | null;

  @Column({ name: "facility_name", type: "text", nullable: true })
  facilityName?: string | null;

  @Column({ name: "selected_by", type: "uuid", nullable: true })
  selectedBy?: string | null;

  @Column({ name: "selected_by_name", type: "text", nullable: true })
  selectedByName?: string | null;

  @Column({ name: "selected_at", type: "timestamptz" })
  selectedAt: Date;

  @Column({ default: false })
  confirmed: boolean;

  @Column({ name: "confirmed_by", type: "uuid", nullable: true })
  confirmedBy?: string | null;

  @Column({ name: "confirmed_by_name", type: "text", nullable: true })
  confirmedByName?: string | null;

  @Column({ name: "confirmed_at", type: "timestamptz", nullable: true })
  confirmedAt?: Date | null;

  @Column({ type: "jsonb", nullable: true })
  payload?: any;

  @Column({ name: "file_url", type: "text", nullable: true })
  fileUrl?: string | null;

  @Column({ name: "file_name", type: "varchar", length: 255, nullable: true })
  fileName?: string | null;

  @Column({ name: "is_uploaded", type: "boolean", default: false })
  isUploaded: boolean;

  @Column({ name: "staff_name", type: "varchar", length: 255, nullable: true })
  staffName?: string | null;

  @Column({ name: "supervisor_name", type: "varchar", length: 255, nullable: true })
  supervisorName?: string | null;

  @Column({ name: "uploaded_by", type: "uuid", nullable: true })
  uploadedBy?: string | null;

  @Column({ name: "uploaded_at", type: "timestamptz", nullable: true })
  uploadedAt?: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
