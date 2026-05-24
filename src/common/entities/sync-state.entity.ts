import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('sync_states')
export class SyncState {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** e.g. 'attendance' */
  @Column({ unique: true })
  syncType: string;

  @Column({ type: 'timestamptz' })
  lastSyncTime: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
