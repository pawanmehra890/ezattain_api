import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Department, DepartmentDocument } from './entities/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';

@Injectable()
export class DepartmentsService {
    constructor(
        @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
    ) { }

    // Create single department record
    async create(createDepartmentDto: CreateDepartmentDto): Promise<Department> {
        const existing = await this.departmentModel.findOne({ id: createDepartmentDto.id });
        if (existing) {
            const updated = await this.departmentModel.findByIdAndUpdate(existing._id, createDepartmentDto, {
                new: true,
            });
            if (!updated) {
                throw new Error('Failed to update department record');
            }
            return updated;
        }
        return this.departmentModel.create(createDepartmentDto);
    }

    // Bulk create department records
    async bulkCreate(bulkCreateDto: BulkCreateDepartmentDto) {
        const results = {
            created: 0,
            updated: 0,
            errors: [] as string[],
        };

        for (const departmentData of bulkCreateDto.rows) {
            try {
                // Check if record with same ID already exists (duplicate check)
                const existing = await this.departmentModel.findOne({ id: departmentData.id });
                if (existing) {
                    // Duplicate found - UPDATE existing record instead of creating new one
                    await this.departmentModel.findByIdAndUpdate(existing._id, departmentData, {
                        new: true,
                    });
                    results.updated++;
                } else {
                    // New record - CREATE it
                    await this.departmentModel.create(departmentData);
                    results.created++;
                }
            } catch (error) {
                results.errors.push(`Error processing record ID ${departmentData.id}: ${error.message}`);
            }
        }

        return {
            message: 'Department records processed successfully',
            results,
        };
    }

    // Get all departments
    async findAll() {
        return this.departmentModel.find().sort({ name: 1 }).exec();
    }

    // Get department by ID
    async findById(id: number) {
        return this.departmentModel.findOne({ id }).exec();
    }

    // Get departments by customer ID
    async findByCustomerId(customerId: number) {
        return this.departmentModel.find({ customerId }).sort({ name: 1 }).exec();
    }
}

