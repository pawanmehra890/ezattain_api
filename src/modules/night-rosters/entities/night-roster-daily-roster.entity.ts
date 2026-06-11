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

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
