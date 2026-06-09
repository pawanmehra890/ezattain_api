import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("day_reports")
export class DayReport {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ type: "int" })
  reportId: number; // original 'id' from YUNATT

  @Column({ nullable: true, type: "int" })
  staffId?: number;

  @Column({ nullable: true })
  staffName?: string;

  @Column({ nullable: true })
  staffNumber?: string;

  @Column({ nullable: true, type: "int" })
  departmentId?: number;

  @Column({ nullable: true })
  departmentName?: string;

  @Column({ nullable: true })
  date?: string;

  @Column({ nullable: true })
  dateStr?: string;

  @Column({ nullable: true, type: "float" })
  totalShould?: number;

  @Column({ nullable: true, type: "float" })
  totalOnTime?: number;

  @Column({ nullable: true, type: "float" })
  totalLeave?: number;

  @Column({ nullable: true, type: "float" })
  totalLeaveHour?: number;

  @Column({ nullable: true, type: "float" })
  totalHoliday?: number;

  @Column({ nullable: true, type: "float" })
  totalHolidayHour?: number;

  @Column({ nullable: true, type: "float" })
  totalVacation?: number;

  @Column({ nullable: true, type: "float" })
  totalVacationHour?: number;

  @Column({ nullable: true, type: "float" })
  totalAbsent?: number;

  @Column({ nullable: true, type: "float" })
  totalLate?: number;

  @Column({ nullable: true, type: "float" })
  totalLateMinute?: number;

  @Column({ nullable: true, type: "float" })
  totalLv?: number;

  @Column({ nullable: true, type: "float" })
  totalLvMinute?: number;

  @Column({ nullable: true, type: "float" })
  totalNormalOvertimeHour?: number;

  @Column({ nullable: true, type: "float" })
  totalWeekendOvertimeHour?: number;

  @Column({ nullable: true, type: "float" })
  totalHolidayOvertimeHour?: number;

  @Column({ nullable: true, type: "float" })
  totalTrip?: number;

  @Column({ nullable: true, type: "float" })
  totalTripHour?: number;

  @Column({ nullable: true, type: "float" })
  totalAbsentHour?: number;

  @Column({ nullable: true, type: "float" })
  totalWorkHour?: number;

  @Column({ nullable: true, type: "float" })
  totalOvertimeHour?: number;

  @Column({ nullable: true, type: "int" })
  customerId?: number;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
