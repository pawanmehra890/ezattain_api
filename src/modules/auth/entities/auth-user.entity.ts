import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Shelter } from '../../shelters/entities/shelter.entity';
import { Department } from '../../departments/entities/department.entity';
import { Device } from '../../devices/entities/device.entity';

@Entity('auth_users')
export class AuthUser {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ unique: true })
  email: string;

  @Column()
  password: string;

  @Column({ default: 'user' })
  role: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  shelterId?: string;

  @Column({ default: true })
  mfaEnabled: boolean;

  @Column({ nullable: true })
  firstName?: string;

  @Column({ nullable: true })
  lastName?: string;

  @Column({ nullable: true })
  mobileNumber?: string;

  @Column({ nullable: true, name: 'country_code', default: '+1' })
  countryCode?: string;

  @Column({ nullable: true, type: 'text' })
  profilePicture?: string;

  // Custom role name assigned by admin (references roles.name)
  @Column({ nullable: true })
  customRole?: string;

  @Column({ nullable: true, default: 'America/New_York' })
  timezone?: string;

  /** Company accounts: true once a subscription plan has been selected */
  @Column({ name: 'has_plan', default: false })
  hasPlan: boolean;

  @OneToMany(() => Shelter, (shelter) => shelter.company, { lazy: true })
  shelters?: Shelter[];

  @OneToMany(() => Department, (department) => department.company, { lazy: true })
  departments?: Department[];

  @OneToMany(() => Device, (device) => device.company, { lazy: true })
  devices?: Device[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
