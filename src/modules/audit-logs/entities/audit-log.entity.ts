import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from "typeorm";

@Entity("audit_logs")
export class AuditLog {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Index()
  @Column({ name: "user_id", type: "uuid", nullable: true })
  userId?: string | null;

  @Column({ type: "varchar", nullable: true })
  username?: string | null;

  @Index()
  @Column({ type: "varchar" })
  action: string;

  @Index()
  @Column({ type: "varchar" })
  module: string;

  @Column({ name: "resource_id", type: "varchar", nullable: true })
  resourceId?: string | null;

  @Column({ type: "varchar", length: 10 })
  method: string;

  @Column({ type: "text" })
  url: string;

  @Column({ name: "old_data", type: "jsonb", nullable: true })
  oldData?: Record<string, any> | null;

  @Column({ name: "new_data", type: "jsonb", nullable: true })
  newData?: Record<string, any> | null;

  @Column({ type: "jsonb", nullable: true })
  payload?: Record<string, any> | null;

  @Column({ type: "jsonb", nullable: true })
  response?: Record<string, any> | null;

  @Column({ name: "ip_address", type: "varchar", length: 45, nullable: true })
  ipAddress?: string | null;

  @Column({ name: "user_agent", type: "text", nullable: true })
  userAgent?: string | null;

  @Index()
  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;
}
