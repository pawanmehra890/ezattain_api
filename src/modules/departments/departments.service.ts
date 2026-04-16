import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './entities/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';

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
                    ['name', 'code', 'phone', 'remark', 'parentId', 'customerId', ...(shelterId ? ['shelterId'] : [])],
                    ['departmentId'],
                )
                .execute();
            results.updated += bulkCreateDto.rows.length;
        } catch (error) {
            results.errors.push(`Bulk upsert error: ${error.message}`);
        }

        return { message: 'Department records processed successfully', results };
    }

    async findAll(shelterId?: string) {
        const where: any = {};
        if (shelterId) where.shelterId = shelterId;
        return this.departmentRepo.find({ where, order: { name: 'ASC' } });
    }

    async findById(id: number) {
        return this.departmentRepo.findOne({ where: { departmentId: id } });
    }

    async findByCustomerId(customerId: number) {
        return this.departmentRepo.find({ where: { customerId }, order: { name: 'ASC' } });
    }
}
