import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { WorkOrderEmail, WorkOrderEmailDocument } from './entities/work-order-email-template.entity';
import { CreateWorkOrderEmailDto } from './dto/create-email-template.dto';
import { UpdateWorkOrderEmailDto } from './dto/update-email-template.dto';

@Injectable()
export class WorkOrderEmailService {
    private readonly logger = new Logger(WorkOrderEmailService.name);

    constructor(
        @InjectModel(WorkOrderEmail.name)
        private workOrderEmailModel: Model<WorkOrderEmailDocument>,
    ) { }

    /**
     * Create a new email address (shelter-specific)
     */
    async create(createEmailDto: CreateWorkOrderEmailDto, shelterId: string) {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const emailData: any = {
            email: createEmailDto.email,
            isActive: createEmailDto.isActive ?? false,
            name: createEmailDto.name,
            shelterId: new Types.ObjectId(shelterId),
        };

        // Convert categoryId string to ObjectId if provided
        if (createEmailDto.categoryId) {
            if (!Types.ObjectId.isValid(createEmailDto.categoryId)) {
                throw new BadRequestException('Invalid categoryId');
            }
            emailData.categoryId = new Types.ObjectId(createEmailDto.categoryId);
        }

        const emailRecord = new this.workOrderEmailModel(emailData);
        const savedEmail = await emailRecord.save();

        this.logger.log(`Work order email created: ${savedEmail._id} for shelter ${shelterId}`);
        return savedEmail;
    }

    /**
     * Get all email addresses for a shelter
     */
    async findAll(shelterId: string) {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const [emails, totalCount, activeCount] = await Promise.all([
            this.workOrderEmailModel
                .find({ shelterId: new Types.ObjectId(shelterId) })
                .populate('shelterId', 'name code')
                .populate('categoryId', 'name')
                .sort({ createdAt: -1 })
                .exec(),
            this.workOrderEmailModel.countDocuments({ shelterId: new Types.ObjectId(shelterId) }).exec(),
            this.workOrderEmailModel.countDocuments({
                shelterId: new Types.ObjectId(shelterId),
                isActive: true
            }).exec(),
        ]);

        return {
            data: emails,
            total: totalCount,
            active: activeCount,
            inactive: totalCount - activeCount,
        };
    }

    /**
     * Get all email addresses for a shelter filtered by categoryId
     */
    async findByCategoryId(shelterId: string, categoryId: string) {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        if (!categoryId || !Types.ObjectId.isValid(categoryId)) {
            throw new BadRequestException('Valid category ID is required');
        }

        const [emails, totalCount, activeCount] = await Promise.all([
            this.workOrderEmailModel
                .find({
                    shelterId: new Types.ObjectId(shelterId),
                    categoryId: new Types.ObjectId(categoryId),
                })
                .populate('shelterId', 'name code')
                .populate('categoryId', 'name')
                .sort({ createdAt: -1 })
                .exec(),
            this.workOrderEmailModel.countDocuments({
                shelterId: new Types.ObjectId(shelterId),
                categoryId: new Types.ObjectId(categoryId),
            }).exec(),
            this.workOrderEmailModel.countDocuments({
                shelterId: new Types.ObjectId(shelterId),
                categoryId: new Types.ObjectId(categoryId),
                isActive: true,
            }).exec(),
        ]);

        return {
            data: emails,
            total: totalCount,
            active: activeCount,
            inactive: totalCount - activeCount,
        };
    }

    /**
     * Get all active email addresses for a shelter
     */
    async findActiveEmails(shelterId: string): Promise<string[]> {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const activeEmails = await this.workOrderEmailModel
            .find({
                shelterId: new Types.ObjectId(shelterId),
                isActive: true,
            })
            .select('email')
            .exec();

        return activeEmails.map((email) => email.email);
    }

    /**
     * Get active email addresses for a shelter filtered by categoryId
     * Returns emails that match the categoryId OR have no categoryId (null)
     */
    async findActiveEmailsByCategory(shelterId: string, categoryId?: string | Types.ObjectId): Promise<string[]> {
        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const query: any = {
            shelterId: new Types.ObjectId(shelterId),
            isActive: true,
        };

        // If categoryId is provided, get emails with this categoryId OR no categoryId
        if (categoryId) {
            const categoryObjectId = typeof categoryId === 'string'
                ? new Types.ObjectId(categoryId)
                : categoryId;
            query.$or = [
                { categoryId: categoryObjectId },
                { categoryId: null },
                { categoryId: { $exists: false } }
            ];
        } else {
            // If no categoryId, only get emails with no categoryId
            query.$or = [
                { categoryId: null },
                { categoryId: { $exists: false } }
            ];
        }

        const activeEmails = await this.workOrderEmailModel
            .find(query)
            .select('email')
            .exec();

        return activeEmails.map((email) => email.email);
    }

    /**
     * Get a single email address by ID (must belong to the shelter)
     */
    async findOne(id: string, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid email ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const emailRecord = await this.workOrderEmailModel
            .findOne({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .populate('shelterId', 'name code')
            .populate('categoryId', 'name')
            .exec();

        if (!emailRecord) {
            throw new NotFoundException(`Email with ID ${id} not found`);
        }

        return emailRecord;
    }

    /**
     * Update an email address (must belong to the shelter)
     */
    async update(id: string, updateEmailDto: UpdateWorkOrderEmailDto, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid email ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const emailRecord = await this.workOrderEmailModel
            .findOne({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .exec();

        if (!emailRecord) {
            throw new NotFoundException(`Email with ID ${id} not found`);
        }

        // Update only provided fields
        if (updateEmailDto.email !== undefined) {
            emailRecord.email = updateEmailDto.email;
        }
        if (updateEmailDto.isActive !== undefined) {
            emailRecord.isActive = updateEmailDto.isActive;
        }
        if (updateEmailDto.name !== undefined) {
            emailRecord.name = updateEmailDto.name;
        }
        if (updateEmailDto.categoryId !== undefined) {
            if (updateEmailDto.categoryId === null || updateEmailDto.categoryId === '') {
                emailRecord.categoryId = undefined;
            } else {
                if (!Types.ObjectId.isValid(updateEmailDto.categoryId)) {
                    throw new BadRequestException('Invalid categoryId');
                }
                emailRecord.categoryId = new Types.ObjectId(updateEmailDto.categoryId);
            }
        }

        const updatedEmail = await emailRecord.save();
        this.logger.log(`Work order email updated: ${id}`);

        return updatedEmail;
    }

    /**
     * Delete an email address (must belong to the shelter)
     */
    async remove(id: string, shelterId: string) {
        if (!Types.ObjectId.isValid(id)) {
            throw new BadRequestException('Invalid email ID');
        }

        if (!shelterId || !Types.ObjectId.isValid(shelterId)) {
            throw new BadRequestException('Valid shelter ID is required');
        }

        const emailRecord = await this.workOrderEmailModel
            .findOneAndDelete({
                _id: new Types.ObjectId(id),
                shelterId: new Types.ObjectId(shelterId),
            })
            .exec();

        if (!emailRecord) {
            throw new NotFoundException(`Email with ID ${id} not found`);
        }

        this.logger.log(`Work order email deleted: ${id}`);

        return {
            message: 'Email deleted successfully',
            id: id,
        };
    }
}
