import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("night_roster_daily_rosters")
export class NightRosterDailyRoster {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "company_id", type: "uuid" })
  companyId: string;

  @Index()
  @Column({ name: "shelter_id", type: "uuid", nullable: true })
  shelterId?: string;

  @Column({ name: "roster_date", type: "timestamptz" })
  rosterDate: Date;

  @Column({ type: "jsonb" })
  data: any;

  @Column({ name: "created_by", type: "uuid", nullable: true })
  createdBy?: string;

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
