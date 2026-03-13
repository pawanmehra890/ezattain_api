import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('api_sync_logs')
export class ApiSyncLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column()
  module: string; // 'ATTENDANCE' | 'DEPARTMENTS' | 'CLIENTS' | 'DEVICES'

  @Column()
  url: string;

  @Column({ type: 'timestamptz' })
  startTime: Date;

  @Column({ type: 'timestamptz' })
  endTime: Date;

  @Column({ type: 'int' })
  durationMs: number;

  @Column()
  status: string; // 'SUCCESS' | 'FAILURE'

  @Column({ nullable: true, type: 'int' })
  statusCode?: number;

  @Column({ nullable: true, type: 'int' })
  recordsCount?: number;

  @Column({ nullable: true, type: 'text' })
  errorMessage?: string;

  @Column({ nullable: true, type: 'jsonb' })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
