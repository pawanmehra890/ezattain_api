import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Or } from 'typeorm';
import { WorkOrderEmail } from './entities/work-order-email-template.entity';
import { CreateWorkOrderEmailDto } from './dto/create-email-template.dto';
import { UpdateWorkOrderEmailDto } from './dto/update-email-template.dto';

@Injectable()
export class WorkOrderEmailService {
    private readonly logger = new Logger(WorkOrderEmailService.name);

    constructor(
        @InjectRepository(WorkOrderEmail)
        private emailRepo: Repository<WorkOrderEmail>,
    ) { }

    async create(createEmailDto: CreateWorkOrderEmailDto, shelterId: string, companyId?: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const record = this.emailRepo.create({
            email: createEmailDto.email,
            isActive: createEmailDto.isActive ?? false,
            name: createEmailDto.name,
            shelterId,
            categoryId: createEmailDto.categoryId || undefined,
            companyId: companyId || undefined,
        });
        const saved = await this.emailRepo.save(record);
        this.logger.log(`Work order email created: ${saved.id} for shelter ${shelterId}`);
        return saved;
    }

    async findAll(userId: string, shelterId?: string) {
        //if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        let data: WorkOrderEmail[];
        let total: number;
        if (shelterId) {
            [data, total] = await this.emailRepo.findAndCount({ where: { shelterId, companyId: userId }, order: { createdAt: 'DESC' } });
        } else {
            [data, total] = await this.emailRepo.findAndCount({ where: { shelterId }, order: { createdAt: 'DESC' } });
        }
        const active = data.filter(e => e.isActive).length;
        return { data, total, active, inactive: total - active };
    }

    async findByCategoryId(shelterId: string, categoryId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        if (!categoryId) throw new BadRequestException('Valid category ID is required');
        const [data, total] = await this.emailRepo.findAndCount({ where: { shelterId, categoryId }, order: { createdAt: 'DESC' } });
        const active = data.filter(e => e.isActive).length;
        return { data, total, active, inactive: total - active };
    }

    async findActiveEmails(shelterId: string): Promise<string[]> {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const records = await this.emailRepo.find({ where: { shelterId, isActive: true }, select: ['email'] });
        return records.map(r => r.email);
    }

    async findActiveEmailsByCategory(shelterId: string, categoryId?: string): Promise<string[]> {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');

        let records: WorkOrderEmail[];
        if (categoryId) {
            records = await this.emailRepo.find({
                where: [
                    { shelterId, isActive: true, categoryId },
                    { shelterId, isActive: true, categoryId: IsNull() },
                ],
                select: ['email'],
            });
        } else {
            records = await this.emailRepo.find({
                where: { shelterId, isActive: true, categoryId: IsNull() },
                select: ['email'],
            });
        }
        return records.map(r => r.email);
    }

    async findOne(id: string, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const record = await this.emailRepo.findOne({ where: { id, shelterId } });
        if (!record) throw new NotFoundException(`Email with ID ${id} not found`);
        return record;
    }

    async update(id: string, updateEmailDto: UpdateWorkOrderEmailDto, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const record = await this.emailRepo.findOne({ where: { id, shelterId } });
        if (!record) throw new NotFoundException(`Email with ID ${id} not found`);
        if (updateEmailDto.email !== undefined) record.email = updateEmailDto.email;
        if (updateEmailDto.isActive !== undefined) record.isActive = updateEmailDto.isActive;
        if (updateEmailDto.name !== undefined) record.name = updateEmailDto.name;
        if (updateEmailDto.categoryId !== undefined) {
            record.categoryId = (updateEmailDto.categoryId === null || updateEmailDto.categoryId === '') ? undefined : updateEmailDto.categoryId;
        }
        const updated = await this.emailRepo.save(record);
        this.logger.log(`Work order email updated: ${id}`);
        return updated;
    }

    async remove(id: string, shelterId: string) {
        if (!shelterId) throw new BadRequestException('Valid shelter ID is required');
        const record = await this.emailRepo.findOne({ where: { id, shelterId } });
        if (!record) throw new NotFoundException(`Email with ID ${id} not found`);
        await this.emailRepo.remove(record);
        this.logger.log(`Work order email deleted: ${id}`);
        return { message: 'Email deleted successfully', id };
    }
}
