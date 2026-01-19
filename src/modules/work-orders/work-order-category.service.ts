import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { WorkOrderCategory, WorkOrderCategoryDocument } from './entities/work-order-category.entity';
import { CreateWorkOrderCategoryDto } from './dto/create-work-order-category.dto';
import { UpdateWorkOrderCategoryDto } from './dto/update-work-order-category.dto';

@Injectable()
export class WorkOrderCategoryService {
    private readonly logger = new Logger(WorkOrderCategoryService.name);

    constructor(
        @InjectModel(WorkOrderCategory.name)
        private workOrderCategoryModel: Model<WorkOrderCategoryDocument>,
    ) { }

    /**
     * Create a new work order category (shelter-specific)
     */
    async create(createCategoryDto: CreateWorkOrderCategoryDto, shelterId: string) {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const categoryData: any = {
            name: createCategoryDto.name,
            isActive: createCategoryDto.isActive ?? true,
            shelterId: new Types.ObjectId(shelterId),
        };

        const categoryRecord = new this.workOrderCategoryModel(categoryData);
        const savedCategory = await categoryRecord.save();

        this.logger.log(`Work order category created: ${savedCategory._id} for shelter ${shelterId}`);
        return savedCategory;
    }

    /**
     * Get all categories for a shelter
     */
    async findAll(shelterId: string) {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const [categories, totalCount, activeCount] = await Promise.all([
            this.workOrderCategoryModel
                .find({ shelterId: new Types.ObjectId(shelterId) })
                .populate('shelterId', 'name code')
                .sort({ createdAt: -1 })
                .exec(),
            this.workOrderCategoryModel.countDocuments({ shelterId: new Types.ObjectId(shelterId) }).exec(),
            this.workOrderCategoryModel.countDocuments({
                shelterId: new Types.ObjectId(shelterId),
                isActive: true
            }).exec(),
        ]);

        return {
            data: categories,
            total: totalCount,
            active: activeCount,
            inactive: totalCount - activeCount,
        };
    }

    /**
     * Get all active categories for a shelter
     */
    async findActiveCategories(shelterId: string): Promise<WorkOrderCategoryDocument[]> {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const activeCategories = await this.workOrderCategoryModel
            .find({
                shelterId: new Types.ObjectId(shelterId),
                isActive: true,
            })
            .sort({ name: 1 })
            .exec();

        return activeCategories;
    }

    /**
     * Get a single category by ID (must belong to the shelter)
     */
    async findOne(id: string, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid category ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const categoryRecord = await this.workOrderCategoryModel
            .findOne({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .populate('shelterId', 'name code')
            .exec();

        if (!categoryRecord) {
            throw new NotFoundException(`Category with ID ${id} not found`);
        }

        return categoryRecord;
    }

    /**
     * Update a category (must belong to the shelter)
     */
    async update(id: string, updateCategoryDto: UpdateWorkOrderCategoryDto, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid category ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const categoryRecord = await this.workOrderCategoryModel
            .findOne({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .exec();

        if (!categoryRecord) {
            throw new NotFoundException(`Category with ID ${id} not found`);
        }

        // Update only provided fields
        if (updateCategoryDto.name !== undefined) {
            categoryRecord.name = updateCategoryDto.name;
        }
        if (updateCategoryDto.isActive !== undefined) {
            categoryRecord.isActive = updateCategoryDto.isActive;
        }

        const updatedCategory = await categoryRecord.save();
        this.logger.log(`Work order category updated: ${id}`);

        return updatedCategory;
    }

    /**
     * Delete a category (must belong to the shelter)
     */
    async remove(id: string, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid category ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const categoryRecord = await this.workOrderCategoryModel
            .findOneAndDelete({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .exec();

        if (!categoryRecord) {
            throw new NotFoundException(`Category with ID ${id} not found`);
        }

        this.logger.log(`Work order category deleted: ${id}`);

        return {
            message: 'Category deleted successfully',
            id: id,
        };
    }
}
