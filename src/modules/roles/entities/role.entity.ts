import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export interface PagePermission {
  add: boolean;
  view: boolean;
  edit: boolean;
  delete: boolean;
}

export interface RolePermissions {
  [pageKey: string]: PagePermission;
}

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ nullable: true })
  shelterId?: string;

  @Index()
  @Column({ nullable: true, name: 'company_id' })
  companyId?: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description?: string;

  // JSON column storing { pageKey: { add, view, edit, delete } }
  @Column({ type: 'jsonb', default: '{}' })
  permissions: RolePermissions;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
