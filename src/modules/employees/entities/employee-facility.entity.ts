import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("employee_facilities")
@Index(["employeId", "facilityId"], { unique: true })
export class EmployeeFacility {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "employe_id", type: "uuid" })
  employeId: string;

  @Column({ name: "facility_id", type: "uuid" })
  facilityId: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
