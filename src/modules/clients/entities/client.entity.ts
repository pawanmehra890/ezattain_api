import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from "typeorm";

@Entity("clients")
@Index(["email", "shelterId"], { unique: true })
@Index(["phone", "countryCode", "shelterId"], { unique: true })
export class Client {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  fullName: string;

  @Column()
  email: string;

  @Column()
  phone: string;

  @Column({ nullable: true, name: "country_code", default: "+1" })
  countryCode?: string;

  @Column({ nullable: true })
  address?: string;

  @Column({ nullable: true, type: "int" })
  sex?: number;

  @Column({ nullable: true })
  gender?: string;

  @Column({ nullable: true })
  idNumber?: string;

  @Column({ nullable: true, type: "date" })
  dateOfBirth?: Date;

  @Column({ nullable: true })
  emergencyContact?: string;

  @Column({ nullable: true })
  emergencyPhone?: string;

  @Column({ nullable: true, type: "text" })
  notes?: string;

  @Column({ nullable: true })
  caresId?: string;

  @Column()
  shelterId: string;

  @Column({ nullable: true })
  createdByEmployeeId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column({ default: "active" })
  status: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
