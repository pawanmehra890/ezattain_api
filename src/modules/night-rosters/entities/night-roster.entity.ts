import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("night_rosters")
export class NightRoster {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "company_id", type: "uuid" })
  companyId: string;

  @Index()
  @Column({ name: "shelter_id", type: "uuid", nullable: true })
  shelterId?: string;

  @Column({ name: "file_url", type: "text" })
  fileUrl: string;

  @Column({ name: "file_name", type: "varchar", length: 255 })
  fileName: string;

  @Column({ name: "uploaded_by", type: "uuid", nullable: true })
  uploadedBy?: string;

  @Column({ name: "staff_name", type: "varchar", length: 255, nullable: true })
  staffName?: string | null;

  @Column({
    name: "supervisor_name",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  supervisorName?: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
