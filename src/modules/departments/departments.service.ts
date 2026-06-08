import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './entities/department.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Room } from '../rooms/entities/room.entity';
import { WorkOrderCategory } from '../work-orders/entities/work-order-category.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
import { CompanyCreateDepartmentDto } from './dto/company-create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { Not, IsNull } from 'typeorm';
import { JwtUserLike, resolveCompanyIdForInsert, withCompanyId } from '../../common/utils/company-scope.utils';
import { AdminNotificationsService } from '../admin-notifications/admin-notifications.service';

@Injectable()
export class DepartmentsService {
    constructor(
        @InjectRepository(Department) private departmentRepo: Repository<Department>,
        @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
        @InjectRepository(Room) private roomRepo: Repository<Room>,
        @InjectRepository(WorkOrderCategory) private categoryRepo: Repository<WorkOrderCategory>,
        private readonly adminNotificationsService: AdminNotificationsService,
    ) { }

    async create(createDepartmentDto: CreateDepartmentDto, shelterId?: string, user?: JwtUserLike) {
        const companyId = await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId);
        if (createDepartmentDto.id) {
            const existing = await this.departmentRepo.findOne({ where: { departmentId: Number(createDepartmentDto.id) } });
            if (existing) {
                // Update existing: map DTO id → departmentId, leave PK untouched
                const { id, ...rest } = createDepartmentDto as any;
                Object.assign(existing, withCompanyId({ ...rest, departmentId: Number(id) }, companyId));
                if (shelterId) (existing as any).shelterId = shelterId;
                return this.departmentRepo.save(existing);
            }
        }

        // Create new: map DTO id → departmentId, never pass id to TypeORM (auto-UUID PK)
        const { id, ...rest } = createDepartmentDto as any;
        const data: any = withCompanyId({
            ...rest,
            departmentId: id ? Number(id) : Math.floor(Math.random() * 1000000) + 1000000,
            ...(shelterId ? { shelterId } : {}),
        }, companyId);

        return this.departmentRepo.save(this.departmentRepo.create(data));
    }

    async bulkCreate(bulkCreateDto: BulkCreateDepartmentDto, shelterId?: string, user?: JwtUserLike) {
        const results = { created: 0, updated: 0, deleted: 0, errors: [] as string[] };
        if (!bulkCreateDto.rows.length) return { message: 'No records to process', results };
        const companyId = await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId);

        // Delete existing records that share the same (name, shelterId) as incoming synced rows
        // so stale/pending rows for this facility are replaced after Yunatt sync.
        if (shelterId) {
            const seenNameShelterPairs = new Set<string>();
            for (const row of bulkCreateDto.rows) {
                const name = (row as any).name as string | undefined;
                if (!name?.trim()) continue;

                const normalizedName = name.trim().toLowerCase();
                const pairKey = `${shelterId}::${normalizedName}`;
                if (seenNameShelterPairs.has(pairKey)) continue;
                seenNameShelterPairs.add(pairKey);

                try {
                    const deleteResult = await this.departmentRepo
                        .createQueryBuilder()
                        .delete()
                        .from('departments')
                        .where('shelterId = :shelterId', { shelterId })
                        .andWhere('LOWER(TRIM(name)) = :normalizedName', { normalizedName })
                        .execute();
                    results.deleted += deleteResult.affected ?? 0;
                } catch (error) {
                    results.errors.push(`Pre-delete error for ${name}: ${error.message}`);
                }
            }
        }

        // Insert synced rows from Yunatt
        try {
            const values = bulkCreateDto.rows.map(r => {
                const { id, ...rest } = r as any;
                return withCompanyId({
                    ...rest,
                    departmentId: Number(id),
                    customerId: rest.customerId != null ? Number(rest.customerId) : rest.customerId,
                    ...(shelterId ? { shelterId } : {}),
                }, companyId);
            });
            await this.departmentRepo
                .createQueryBuilder()
                .insert()
                .into('departments')
                .values(values)
                .orUpdate(
                    ['name', 'code', 'phone', 'remark', 'parentId', 'shelterId', 'company_id'],
                    ['customerId', 'departmentId'],
                )
                .execute();
            results.created += bulkCreateDto.rows.length;
        } catch (error) {
            results.errors.push(`Bulk insert error: ${error.message}`);
        }

        return { message: 'Department records processed successfully', results };
    }

    /**
     * Remove company-submitted pending departments for a facility once Yunatt sync
     * has returned matching department names.
     */
    async removePendingDepartmentsByNames(shelterId: string, names: string[]): Promise<number> {
        const normalizedNames = [...new Set(
            names.map((n) => n?.trim().toLowerCase()).filter((n): n is string => !!n),
        )];
        if (!shelterId || normalizedNames.length === 0) return 0;

        const deleteResult = await this.departmentRepo
            .createQueryBuilder()
            .delete()
            .from('departments')
            .where('shelterId = :shelterId', { shelterId })
            .andWhere('departmentId IS NULL')
            .andWhere('LOWER(TRIM(name)) IN (:...normalizedNames)', { normalizedNames })
            .execute();

        return deleteResult.affected ?? 0;
    }

    async findAll(shelterId?: string, companyId?: string) {
        if (companyId) {
            // Company users see:
            // 1. Departments they created directly (companyId matches)
            // 2. Departments whose customerId matches any shelter that belongs to this company
            const companyShelters = await this.shelterRepo.find({
                where: { companyId },
                select: ['customerId'],
            });

            const customerIds = companyShelters
                .map(s => s.customerId)
                .filter((cid): cid is string => !!cid)
                .map(cid => Number(cid))
                .filter(cid => !isNaN(cid));

            const qb = this.departmentRepo
                .createQueryBuilder('d')
                .where('d.companyId = :companyId', { companyId });

            if (customerIds.length > 0) {
                qb.orWhere('d.customerId IN (:...customerIds)', { customerIds });
            }

            return qb.orderBy('d.name', 'ASC').getMany();
        }

        const where: any = {};
        if (shelterId) {
            where.shelterId = shelterId;
        }
        where.customerId = Not(IsNull());
        return this.departmentRepo.find({ where, order: { name: 'ASC' } });
    }

    /**
     * Returns shelters that have at least one pending department (departmentId IS NULL),
     * joined with the shelters table to include the facility name.
     * Used by the admin "Department Requests" page.
     */
    async getPendingFacilities(): Promise<{
        statusCode: number;
        message: string;
        data: { shelterId: string; facilityName: string; facilityCode: string; companyName: string; pendingCount: number }[];
    }> {
        const rows = await this.departmentRepo
            .createQueryBuilder('d')
            .select('d.shelterId', 'shelterId')
            .addSelect('s.name', 'facilityName')
            .addSelect('s.code', 'facilityCode')
            .addSelect("CONCAT(au.firstName, ' ', au.lastName)", 'companyName')
            .addSelect('COUNT(d.id)', 'pendingCount')
            .innerJoin(Shelter, 's', 's.id::text = d.shelterId')
            .leftJoin('auth_users', 'au', 'd.company_id = au.id')
            .where('d.departmentId IS NULL')
            .andWhere('d.shelterId IS NOT NULL')
            .groupBy('d.shelterId')
            .addGroupBy('s.name')
            .addGroupBy('s.code')
            .addGroupBy("CONCAT(au.firstName, ' ', au.lastName)")
            .getRawMany();

        return {
            statusCode: 200,
            message: 'Pending facilities fetched successfully',
            data: rows.map((r) => ({
                shelterId: r.shelterId,
                facilityName: r.facilityName ?? r.shelterId,
                facilityCode: r.facilityCode ?? '',
                companyName: r.companyName?.trim() || 'N/A',
                pendingCount: Number(r.pendingCount),
            })),
        };
    }

    /**
     * Returns all pending departments (departmentId IS NULL) for a given shelterId.
     * Used by the admin "Department Requests" page when viewing a facility's requests.
     */
    async getPendingDepartmentsByFacility(shelterId: string): Promise<{ statusCode: number; message: string; data: any[] }> {
        const pending = await this.departmentRepo
            .createQueryBuilder('d')
            .leftJoin('auth_users', 'au', 'd.company_id = au.id')
            .select([
                'd.id', 'd.name', 'd.code', 'd.phone', 'd.remark',
                'd.shelterId', 'd.companyId', 'd.departmentId', 'd.customerId',
                'd.createdAt', 'd.updatedAt',
            ])
            .addSelect("CONCAT(au.firstName, ' ', au.lastName)", 'companyName')
            .where('d.shelterId = :shelterId', { shelterId })
            .andWhere('d.departmentId IS NULL')
            .orderBy('d.createdAt', 'DESC')
            .getRawAndEntities();

        const data = pending.entities.map((e, i) => ({
            ...e,
            companyName: pending.raw[i]?.companyName?.trim() || 'N/A',
        }));

        return {
            statusCode: 200,
            message: 'Pending departments fetched successfully',
            data,
        };
    }

    async findById(id: number) {
        return this.departmentRepo.findOne({ where: { departmentId: id } });
    }

    async findByCustomerId(customerId: number) {
        const departments = await this.departmentRepo.find({ where: { customerId }, order: { name: 'ASC' } });

        // Find shelters with this customerId, then fetch their rooms and categories
        const shelters = await this.shelterRepo.find({
            where: { customerId: String(customerId) },
            select: ['id', 'name', 'code'],
        });

        let rooms: Room[] = [];
        let categories: WorkOrderCategory[] = [];

        if (shelters.length > 0) {
            const shelterIds = shelters.map(s => s.id);

            rooms = await this.roomRepo
                .createQueryBuilder('r')
                .where('r.shelterId IN (:...shelterIds)', { shelterIds })
                .andWhere('r.deletedAt IS NULL')
                .orderBy('r.roomNumber', 'ASC')
                .getMany();

            categories = await this.categoryRepo
                .createQueryBuilder('c')
                .where('c.shelterId IN (:...shelterIds)', { shelterIds })
                .orderBy('c.name', 'ASC')
                .getMany();
        }

        return { departments, rooms, categories };
    }

    /**
     * Create one or more departments for a company user.
     * - facilityId  → shelterId
     * - companyId   → req.user.userId (current logged-in company user)
     * - status      → 'pending' (default)
     * - All YUNATT-specific fields (departmentId, customerId, createDate, parentId, etc.) are left null.
     */
    async companyCreateDepartments(
        dto: CompanyCreateDepartmentDto,
        companyId: string,
    ): Promise<{ statusCode: number; message: string; data: Department[] }> {
        if (!dto.departments?.length) {
            throw new BadRequestException('At least one department row is required');
        }

        const normalizedNames = dto.departments.map((row) => row.name?.trim().toLowerCase()).filter(Boolean);
        const duplicateNames = normalizedNames.filter((name, index) => normalizedNames.indexOf(name) !== index);
        if (duplicateNames.length > 0) {
            throw new BadRequestException('Each department name can only be added once per request');
        }

        const created: Department[] = [];

        for (const row of dto.departments) {
            const dept = this.departmentRepo.create({
                name: row.name,
                code: row.code ?? undefined,
                phone: row.phone ?? undefined,
                remark: row.remark ?? undefined,
                shelterId: dto.facilityId,
                companyId,
                // YUNATT fields intentionally left null until synced
                departmentId: undefined,
                customerId: undefined,
                parentId: undefined,
                createDate: undefined,
                createDateStr: undefined,
            });
            const saved = await this.departmentRepo.save(dept);
            created.push(saved as Department);
        }

        await this.adminNotificationsService.notifyDepartmentsCreated({
            companyId,
            shelterId: dto.facilityId,
            departmentNames: created.map((dept) => dept.name),
            referenceIds: created.map((dept) => dept.id),
        });

        return {
            statusCode: 201,
            message: `${created.length} department(s) created successfully`,
            data: created,
        };
    }

    /**
     * Update a pending (not-yet-synced) department created by the company user.
     * Only the owning company user can update their own department.
     * Departments that have already been synced (departmentId is set) cannot be edited.
     */
    async companyUpdateDepartment(
        id: string,
        dto: UpdateDepartmentDto,
        companyId: string,
    ): Promise<{ statusCode: number; message: string; data: Department }> {
        const dept = await this.departmentRepo.findOne({ where: { id } });

        if (!dept) {
            throw new NotFoundException('Department not found');
        }

        if (dept.companyId !== companyId) {
            throw new ForbiddenException('You do not have permission to edit this department');
        }

        if (dept.departmentId != null) {
            throw new ForbiddenException('Synced departments cannot be edited');
        }

        dept.name = dto.name;
        dept.code = dto.code ?? dept.code;
        dept.phone = dto.phone ?? dept.phone;
        dept.remark = dto.remark ?? dept.remark;

        const updated = await this.departmentRepo.save(dept);

        return {
            statusCode: 200,
            message: 'Department updated successfully',
            data: updated,
        };
    }

    /**
     * Delete a pending (not-yet-synced) department created by the company user.
     * Only the owning company user can delete their own department.
     * Synced departments (departmentId is set) cannot be deleted.
     */
    async companyDeleteDepartment(
        id: string,
        companyId: string,
    ): Promise<{ statusCode: number; message: string }> {
        const dept = await this.departmentRepo.findOne({ where: { id } });

        if (!dept) {
            throw new NotFoundException('Department not found');
        }

        if (dept.companyId !== companyId) {
            throw new ForbiddenException('You do not have permission to delete this department');
        }

        if (dept.departmentId != null) {
            throw new ForbiddenException('Synced departments cannot be deleted');
        }

        await this.departmentRepo.remove(dept);

        return {
            statusCode: 200,
            message: 'Department deleted successfully',
        };
    }
}
