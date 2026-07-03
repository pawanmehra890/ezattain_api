import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { Announcement } from "./announcement.entity";

@Entity("announcement_history")
export class AnnouncementHistory {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "announcement_id" })
  announcementId: string;

  @Column({ name: "recipients_type" })
  recipientsType: string;

  @Column({ name: "recipient_name", nullable: true })
  recipientName?: string;

  @Column({ nullable: true })
  email?: string;

  @Column({ name: "phone_number", nullable: true })
  phoneNumber?: string;

  @Column({ name: "whatsapp_number", nullable: true })
  whatsappNumber?: string;

  @Column({ name: "sent_by", nullable: true })
  sentBy?: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt: Date;

  @ManyToOne(() => Announcement, { onDelete: "CASCADE" })
  @JoinColumn({ name: "announcement_id" })
  announcement?: Announcement;
}
