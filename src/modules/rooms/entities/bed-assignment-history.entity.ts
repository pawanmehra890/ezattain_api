import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("bed_assignment_history")
@Index(["roomId", "bedNumber"])
@Index(["enrollId"])
@Index(["shelterId"])
export class BedAssignmentHistory {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  roomId: string;

  @Column()
  roomNumber: string;

  @Column()
  bedNumber: string;

  @Column({ type: "int" })
  enrollId: number;

  @Column({ nullable: true })
  clientName?: string;

  @Column()
  action: string; // 'assigned' | 'unassigned'

  @Column()
  shelterId: string;

  @Column({ nullable: true })
  assignedBy?: string;

  @Column({ nullable: true, type: "text" })
  notes?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
