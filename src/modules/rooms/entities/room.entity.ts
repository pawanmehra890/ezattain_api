import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

// Bed is now a plain sub-object stored as JSONB in the Room entity
export class Bed {
  bedNumber: string;
  status: string; // 'vacant' | 'occupied' | 'out of order'
  assignedUserId?: number;
  assignedClientName?: string;
}

@Entity("rooms")
export class Room {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  roomNumber: string;

  @Column({ type: "int" })
  floor: number;

  @Column({ type: "jsonb", default: [] })
  beds: Bed[];

  @Column({ nullable: true })
  shelterId: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column({ nullable: true, type: "timestamptz" })
  deletedAt?: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
