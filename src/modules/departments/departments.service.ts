import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Department, DepartmentDocument } from './entities/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { BulkCreateDepartmentDto } from './dto/bulk-create-department.dto';

@Injectable()
export class DepartmentsService {
    constructor(
        @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
    ) { }

    // Create single department record
    async create(createDepartmentDto: CreateDepartmentDto, shelterId?: string) {
        // If ID is provided, use legacy sync logic
        if (createDepartmentDto.id) {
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
        }

        const data: any = { ...createDepartmentDto };

        if (shelterId) {
            data.shelterId = new Types.ObjectId(shelterId);
        }

        // If no ID provided, generate a random one (for backward compatibility if needed) or just skip it
        // The schema has 'id' as optional now, but for safety in case other parts rely on it being a number:
        if (!data.id) {
            data.id = Math.floor(Math.random() * 1000000) + 1000000; // Random ID > 1000000 to avoid conflict with legacy
        }

        return this.departmentModel.create(data);
    }

    // Bulk create department records
    async bulkCreate(bulkCreateDto: BulkCreateDepartmentDto, shelterId?: string) {
        const results = {
            created: 0,
            updated: 0,
            errors: [] as string[],
        };

        for (const departmentData of bulkCreateDto.rows) {
            try {
                // Check if record with same ID already exists (duplicate check)
                // If shelterId is provided, check for duplicate within that shelter only
                const query: any = { id: departmentData.id };
                if (shelterId) {
                    query.shelterId = new Types.ObjectId(shelterId);
                }

                const existing = await this.departmentModel.findOne(query);

                if (existing) {
                    // Duplicate found - UPDATE existing record instead of creating new one
                    // Ensure we don't overwrite the shelterId if it exists (though it should match query)
                    const updateData = { ...departmentData };
                    if (shelterId) {
                        (updateData as any).shelterId = new Types.ObjectId(shelterId);
                    }

                    await this.departmentModel.findByIdAndUpdate(existing._id, updateData, {
                        new: true,
                    });
                    results.updated++;
                } else {
                    // New record - CREATE it
                    const createData: any = { ...departmentData };
                    if (shelterId) {
                        createData.shelterId = new Types.ObjectId(shelterId);
                    }

                    await this.departmentModel.create(createData);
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
    async findAll(shelterId?: string) {
        const query: any = {};
        if (shelterId) {
            query.shelterId = new Types.ObjectId(shelterId);
        }
        return this.departmentModel.find(query).sort({ name: 1 }).exec();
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

