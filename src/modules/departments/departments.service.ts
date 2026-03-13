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
                Object.assign(existing, createDepartmentDto);
                return this.departmentRepo.save(existing);
            }
        }

        const data: any = { ...createDepartmentDto };
        if (shelterId) data.shelterId = shelterId;
        if (!data.id) data.id = Math.floor(Math.random() * 1000000) + 1000000;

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
                    Object.assign(existing, departmentData);
                    if (shelterId) (existing as any).shelterId = shelterId;
                    await this.departmentRepo.save(existing);
                    results.updated++;
                } else {
                    const createData: any = { ...departmentData };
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
