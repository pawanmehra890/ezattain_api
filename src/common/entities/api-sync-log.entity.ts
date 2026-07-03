import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("api_sync_logs")
export class ApiSyncLog {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column()
  module: string; // 'ATTENDANCE' | 'DEPARTMENTS' | 'USERS' | 'LEAVE_RECORDS' | 'DAY_REPORTS' | 'MONTH_REPORTS'

  @Column()
  url: string;

  @Column({ type: "timestamptz" })
  startTime: Date;

  @Column({ type: "timestamptz" })
  endTime: Date;

  @Column({ type: "int" })
  durationMs: number;

  @Column()
  status: string; // 'SUCCESS' | 'FAILURE'

  @Column({ nullable: true, type: "int" })
  statusCode?: number;

  @Column({ nullable: true, type: "int" })
  recordsCount?: number;

  @Column({ nullable: true, type: "text" })
  errorMessage?: string;

  /** Query params / body sent to Yunatt (token redacted) */
  @Column({ nullable: true, type: "jsonb" })
  requestPayload?: Record<string, any>;

  /** Full JSON response from Yunatt (rows truncated to first 5 for space) */
  @Column({ nullable: true, type: "jsonb" })
  responseBody?: Record<string, any>;

  /** ID of the user who manually triggered the sync (null for cron-triggered) */
  @Column({ nullable: true })
  userId?: string;

  @Column({ nullable: true, type: "jsonb" })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
