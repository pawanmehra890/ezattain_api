import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from "typeorm";
import { Country } from "./country.entity";

@Entity("states")
@Unique(["code", "countryId"])
export class State {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column()
  name: string;

  @Column({ nullable: true, length: 10 })
  code?: string; // e.g. "CA", "NY"

  @Column()
  countryId: string;

  @ManyToOne(() => Country, (country) => country.states, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "countryId" })
  country: Country;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
