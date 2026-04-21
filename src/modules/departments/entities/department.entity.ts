import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

@Entity('departments')
@Unique('UQ_department_customer', ['customerId', 'departmentId'])
export class Department {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ nullable: true, type: 'int' })
  departmentId?: number; // original 'id' from YUNATT

  @Column()
  name: string;

  @Column({ nullable: true })
  code?: string;

  @Column({ nullable: true })
  phone?: string;

  @Column({ nullable: true })
  createDate?: string;

  @Column({ nullable: true })
  createDateStr?: string;

  @Column({ nullable: true })
  remark?: string;

  @Column({ nullable: true, type: 'int' })
  parentId?: number;

  @Column({ nullable: true, type: 'int' })
  customerId?: number;

  @Column({ nullable: true })
  shelterId?: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
