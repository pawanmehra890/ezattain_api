import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("night_roster_client_checks")
@Index(["companyId"])
@Index(["shelterId"])
@Index(["snapshotId"])
@Index(["snapshotId", "enrollId"], { unique: true })
export class NightRosterClientCheck {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "company_id", type: "uuid" })
  companyId: string;

  @Index()
  @Column({ name: "shelter_id", type: "uuid" })
  shelterId: string;

  @Index()
  @Column({ name: "snapshot_id", type: "uuid" })
  snapshotId: string;

  @Column({ name: "enroll_id", type: "int" })
  enrollId: number;

  @Column({ name: "client_name", type: "text", nullable: true })
  clientName?: string | null;

  @Column({ default: false })
  checked: boolean;

  @Column({ type: "text" }) // 'present' | 'has_pass' | 'absent'
  status: string;

  @Column({ name: "checked_by", type: "uuid", nullable: true })
  checkedBy?: string | null;

  @Column({ name: "checked_by_name", type: "text", nullable: true })
  checkedByName?: string | null;

  @Column({ name: "checked_at", type: "timestamptz", nullable: true })
  checkedAt?: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
