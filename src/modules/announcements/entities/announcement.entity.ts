import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from "typeorm";

@Entity("announcements")
export class Announcement {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  subject: string;

  @Column({ type: "text" })
  message: string;

  @Column({ type: "jsonb", default: [] })
  emails: string[];

  @Column({ type: "jsonb", default: [] })
  phones: string[];

  @Column({ type: "jsonb", default: [], name: "whatsapp_numbers" })
  whatsappNumbers: string[];

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ nullable: true, name: "company_id" })
  companyId?: string;

  @Column({ nullable: true })
  createdBy?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
