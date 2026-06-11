import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from "typeorm";

@Entity("night_roster_snapshots")
export class NightRosterSnapshot {
    @PrimaryGeneratedColumn("uuid")
    id: string;

    @Index()
    @Column({ name: "company_id", type: "uuid" })
    companyId: string;

    @Index()
    @Column({ name: "shelter_id", type: "uuid", nullable: true })
    shelterId?: string;

    @Column({ name: "snapshot_at", type: "timestamptz" })
    snapshotAt: Date;

    @Column({ type: "jsonb" })
    data: any;

    @Column({ name: "created_by", type: "uuid", nullable: true })
    createdBy?: string;

    @CreateDateColumn({ name: "created_at", type: "timestamptz" })
    createdAt: Date;

    @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
    updatedAt: Date;
}
