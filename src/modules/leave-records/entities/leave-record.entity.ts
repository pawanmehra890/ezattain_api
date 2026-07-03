import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("leave_records")
export class LeaveRecord {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ type: "int" })
  recordId: number; // original 'id' from YUNATT

  @Column({ nullable: true, type: "int" })
  staffId?: number;

  @Column({ nullable: true })
  oddNumbers?: string;

  @Column({ nullable: true, type: "int" })
  genre?: number;

  @Column({ nullable: true })
  typeId?: string;

  @Column({ nullable: true })
  typeName?: string;

  @Column({ nullable: true, type: "bigint" })
  startTime?: number;

  @Column({ nullable: true })
  startTimeStr?: string;

  @Column({ nullable: true, type: "bigint" })
  endTime?: number;

  @Column({ nullable: true })
  endTimeStr?: string;

  @Column({ nullable: true, type: "float" })
  day?: number;

  @Column({ nullable: true, type: "float" })
  hour?: number;

  @Column({ nullable: true, type: "float" })
  minute?: number;

  @Column({ nullable: true })
  reason?: string;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true, type: "int" })
  passed?: number;

  @Column({ nullable: true, type: "int" })
  approveId?: number;

  @Column({ nullable: true, type: "bigint" })
  approveTime?: number;

  @Column({ nullable: true })
  inLongitude?: string;

  @Column({ nullable: true })
  inLatitude?: string;

  @Column({ nullable: true })
  inAddress?: string;

  @Column({ nullable: true })
  outLongitude?: string;

  @Column({ nullable: true })
  outLatitude?: string;

  @Column({ nullable: true })
  outAddress?: string;

  @Column({ nullable: true, type: "bigint" })
  gmtCreate?: number;

  @Column({ nullable: true, type: "bigint" })
  gmtModified?: number;

  @Column({ nullable: true, type: "int" })
  customerId?: number;

  @Column({ nullable: true })
  staffIds?: string;

  @Column({ nullable: true })
  staffName?: string;

  @Column({ nullable: true })
  staffNumber?: string;

  @Column({ nullable: true })
  approveName?: string;

  @Column({ nullable: true })
  approveTimeStr?: string;

  @Column({ nullable: true, type: "jsonb" })
  processDtos?: any[];

  @Column({ nullable: true })
  rightGenre?: boolean;

  @Column({ nullable: true })
  rightTime?: boolean;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
