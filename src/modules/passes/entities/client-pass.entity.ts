import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("client_passes")
export class ClientPass {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ nullable: true })
  clientId?: string;

  @Column({ nullable: true, type: "int" })
  enrollId?: number;

  @Column()
  shelterId: string;

  // Full UTC datetime (date + time combined, converted from shelter timezone at creation)
  @Column({ type: "timestamptz" })
  startDate: Date;

  @Column({ type: "timestamptz" })
  endDate: Date;

  // Legacy columns — nullable, kept for zero-downtime migration of old rows
  @Column({ nullable: true })
  startTime?: string;

  @Column({ nullable: true })
  endTime?: string;

  @Column({ nullable: true })
  timezone?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
