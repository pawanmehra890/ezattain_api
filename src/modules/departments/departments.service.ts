import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './entities/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';
import { CompanyCreateDepartmentDto } from './dto/company-create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
    constructor(
        @InjectRepository(Department) private departmentRepo: Repository<Department>,
    ) { }

    async create(createDepartmentDto: CreateDepartmentDto, shelterId?: string) {
        if (createDepartmentDto.id) {
            const existing = await this.departmentRepo.findOne({ where: { departmentId: Number(createDepartmentDto.id) } });
            if (existing) {
                // Update existing: map DTO id → departmentId, leave PK untouched
                const { id, ...rest } = createDepartmentDto as any;
                Object.assign(existing, { ...rest, departmentId: Number(id) });
                if (shelterId) (existing as any).shelterId = shelterId;
                return this.departmentRepo.save(existing);
            }
        }

        // Create new: map DTO id → departmentId, never pass id to TypeORM (auto-UUID PK)
        const { id, ...rest } = createDepartmentDto as any;
        const data: any = {
            ...rest,
            departmentId: id ? Number(id) : Math.floor(Math.random() * 1000000) + 1000000,
        };
        if (shelterId) data.shelterId = shelterId;

        return this.departmentRepo.save(this.departmentRepo.create(data));
    }

    async bulkCreate(bulkCreateDto: BulkCreateDepartmentDto, shelterId?: string) {
        const results = { created: 0, updated: 0, errors: [] as string[] };
        if (!bulkCreateDto.rows.length) return { message: 'No records to process', results };

        // Bulk upsert — single SQL statement for all rows
        try {
            const values = bulkCreateDto.rows.map(r => {
                const { id, ...rest } = r as any;
                return { ...rest, departmentId: Number(id), ...(shelterId ? { shelterId } : {}) };
            });
            await this.departmentRepo
                .createQueryBuilder()
                .insert()
                .into('departments')
                .values(values)
                .orUpdate(
                    ['name', 'code', 'phone', 'remark', 'parentId', 'shelterId'],
                    ['customerId', 'departmentId'],
                )
                .execute();
            results.updated += bulkCreateDto.rows.length;
        } catch (error) {
            results.errors.push(`Bulk upsert error: ${error.message}`);
        }

        return { message: 'Department records processed successfully', results };
    }

    async findAll(shelterId?: string, companyId?: string) {
        const where: any = {};
        if (companyId) {
            // Company users only see departments they created
            where.companyId = companyId;
        } else if (shelterId) {
            where.shelterId = shelterId;
        }
        return this.departmentRepo.find({ where, order: { name: 'ASC' } });
    }

    async findById(id: number) {
        return this.departmentRepo.findOne({ where: { departmentId: id } });
    }

    async findByCustomerId(customerId: number) {
        return this.departmentRepo.find({ where: { customerId }, order: { name: 'ASC' } });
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
}
