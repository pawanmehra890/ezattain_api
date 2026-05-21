import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkOrderCategory } from './entities/work-order-category.entity';
import { CreateWorkOrderCategoryDto } from './dto/create-work-order-category.dto';
import { UpdateWorkOrderCategoryDto } from './dto/update-work-order-category.dto';

@Injectable()
export class WorkOrderCategoryService {
    private readonly logger = new Logger(WorkOrderCategoryService.name);

    constructor(
        @InjectRepository(WorkOrderCategory)
        private categoryRepo: Repository<WorkOrderCategory>,
    ) { }

    async create(createCategoryDto: CreateWorkOrderCategoryDto, shelterId: string, companyId?: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const category = this.categoryRepo.create({
            name: createCategoryDto.name,
            description: createCategoryDto.description,
            isActive: createCategoryDto.isActive ?? true,
            shelterId,
            ...(companyId ? { companyId } : {}),
        });
        const saved = await this.categoryRepo.save(category);
        this.logger.log(`Work order category created: ${saved.id} for shelter ${shelterId}`);
        return saved;
    }

    async findAll(shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const [data, total] = await this.categoryRepo.findAndCount({ where: { shelterId }, order: { createdAt: 'DESC' } });
        const active = data.filter(c => c.isActive).length;
        return { data, total, active, inactive: total - active };
    }

    async findActiveCategories(shelterId: string): Promise<WorkOrderCategory[]> {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        return this.categoryRepo.find({ where: { shelterId, isActive: true }, order: { name: 'ASC' } });
    }

    async findOne(id: string, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const category = await this.categoryRepo.findOne({ where: { id, shelterId } });
        if (!category) throw new NotFoundException(`Category with ID ${id} not found`);
        return category;
    }

    async update(id: string, updateCategoryDto: UpdateWorkOrderCategoryDto, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const category = await this.categoryRepo.findOne({ where: { id, shelterId } });
        if (!category) throw new NotFoundException(`Category with ID ${id} not found`);
        if (updateCategoryDto.name !== undefined) category.name = updateCategoryDto.name;
        if (updateCategoryDto.description !== undefined) category.description = updateCategoryDto.description;
        if (updateCategoryDto.isActive !== undefined) category.isActive = updateCategoryDto.isActive;
        const updated = await this.categoryRepo.save(category);
        this.logger.log(`Work order category updated: ${id}`);
        return updated;
    }

    async remove(id: string, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const category = await this.categoryRepo.findOne({ where: { id, shelterId } });
        if (!category) throw new NotFoundException(`Category with ID ${id} not found`);
        await this.categoryRepo.remove(category);
        this.logger.log(`Work order category deleted: ${id}`);
        return { message: 'Category deleted successfully', id };
    }
}
