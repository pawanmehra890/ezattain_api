import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('client_passes')
export class ClientPass {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true })
  clientId?: string;

  @Column({ nullable: true, type: 'int' })
  enrollId?: number;

  @Column()
  shelterId: string;

  @Column({ type: 'timestamptz' })
  startDate: Date;

  @Column()
  startTime: string;

  @Column({ type: 'timestamptz' })
  endDate: Date;

  @Column()
  endTime: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
