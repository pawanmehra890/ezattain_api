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

        for (const departmentData of bulkCreateDto.rows) {
            try {
                const whereClause: any = { departmentId: departmentData.id };
                if (shelterId) whereClause.shelterId = shelterId;

                const existing = await this.departmentRepo.findOne({ where: whereClause });

                if (existing) {
                    // Update: map DTO id → departmentId, never overwrite the UUID PK
                    const { id, ...rest } = departmentData as any;
                    Object.assign(existing, { ...rest, departmentId: Number(id) });
                    if (shelterId) (existing as any).shelterId = shelterId;
                    await this.departmentRepo.save(existing);
                    results.updated++;
                } else {
                    // Create: map DTO id → departmentId, strip id so PK stays auto-UUID
                    const { id, ...rest } = departmentData as any;
                    const createData: any = {
                        ...rest,
                        departmentId: Number(id),
                    };
                    if (shelterId) createData.shelterId = shelterId;
                    await this.departmentRepo.save(this.departmentRepo.create(createData));
                    results.created++;
                }
            } catch (error) {
                results.errors.push(`Error processing record ID ${departmentData.id}: ${error.message}`);
            }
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
