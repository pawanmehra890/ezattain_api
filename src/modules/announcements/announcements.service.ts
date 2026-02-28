import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Announcement, AnnouncementDocument } from './entities/announcement.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EmailService } from '../email/email.service';

@Injectable()
export class AnnouncementsService {
    private readonly logger = new Logger(AnnouncementsService.name);

    constructor(
        @InjectModel(Announcement.name)
        private announcementModel: Model<AnnouncementDocument>,
        @InjectModel(Shelter.name)
        private shelterModel: Model<ShelterDocument>,
        private emailService: EmailService,
    ) { }

    /**
     * Create a new announcement and send emails to all recipients
     */
    async create(
        createAnnouncementDto: CreateAnnouncementDto,
        shelterId?: string,
        userId?: string,
    ) {
        try {
            // Create announcement document
            const announcementData: any = {
                ...createAnnouncementDto,
            };

            if (shelterId) {
                announcementData.shelterId = new Types.ObjectId(shelterId);
            }

            if (userId) {
                announcementData.createdBy = new Types.ObjectId(userId);
            }

            const announcement = new this.announcementModel(announcementData);
            const savedAnnouncement = await announcement.save();

            // Get shelter's custom email settings if available
            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            if (shelterId) {
                const shelter = await this.shelterModel.findById(shelterId).select('fromEmail fromName').exec();
                if (shelter) {
                    customFromEmail = shelter.fromEmail || undefined;
                    customFromName = shelter.fromName || undefined;
                }
            }

            // Send emails to all recipients asynchronously in background (queue system) - don't wait for them
            this.sendAnnouncementEmails(
                createAnnouncementDto.subject,
                createAnnouncementDto.message,
                createAnnouncementDto.emails,
                customFromEmail,
                customFromName,
            ).catch(error => {
                this.logger.error(`Error sending announcement emails in background: ${error.message}`);
            });

            this.logger.log(`Announcement created: ${savedAnnouncement._id}`);

            return {
                success: true,
                message: 'Announcement created successfully. Emails are being sent in the background.',
                data: savedAnnouncement,
            };
        } catch (error) {
            this.logger.error(`Error creating announcement: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get all announcements with pagination and date filters
     */
    async findAll(
        shelterId?: string,
        page: number = 1,
        limit: number = 10,
        startDate?: string,
        endDate?: string,
    ) {
        try {
            const filter: any = {};

            // Filter by shelter if provided
            if (shelterId) {
                filter.shelterId = new Types.ObjectId(shelterId);
            }

            // Date range filter
            if (startDate || endDate) {
                filter.createdAt = {};
                if (startDate) {
                    filter.createdAt.$gte = new Date(startDate);
                }
                if (endDate) {
                    // Set to end of day
                    const endDateTime = new Date(endDate);
                    endDateTime.setHours(23, 59, 59, 999);
                    filter.createdAt.$lte = endDateTime;
                }
            }

            const skip = (page - 1) * limit;

            const [announcements, total] = await Promise.all([
                this.announcementModel
                    .find(filter)
                    .populate('shelterId', 'name _id')
                    .populate('createdBy', 'name email')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean()
                    .exec(),
                this.announcementModel.countDocuments(filter),
            ]);

            // Map announcements to include shelter name
            const announcementsWithShelter = announcements.map((announcement: any) => {
                // Handle populated shelterId (can be ObjectId or populated object)
                const shelterIdObj = announcement.shelterId;
                let shelterName: string | null = null;
                let shelterIdStr: string | null = null;

                if (shelterIdObj) {
                    if (typeof shelterIdObj === 'object' && 'name' in shelterIdObj) {
                        // Populated object
                        shelterName = shelterIdObj.name || null;
                        shelterIdStr = shelterIdObj._id?.toString() || shelterIdObj.toString();
                    } else {
                        // Just ObjectId
                        shelterIdStr = shelterIdObj.toString();
                    }
                }

                const announcementObj: any = {
                    ...announcement,
                    shelterName,
                    shelterId: shelterIdStr,
                };
                return announcementObj;
            });

            return {
                success: true,
                data: announcementsWithShelter,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                },
            };
        } catch (error) {
            this.logger.error(`Error fetching announcements: ${error.message}`);
            throw error;
        }
    }

    /**
     * Get a single announcement by ID
     */
    async findOne(id: string, shelterId?: string) {
        try {
            const filter: any = { _id: id };

            if (shelterId) {
                filter.shelterId = new Types.ObjectId(shelterId);
            }

            const announcement = await this.announcementModel
                .findOne(filter)
                .populate('shelterId', 'name _id')
                .populate('createdBy', 'name email')
                .lean()
                .exec();

            if (!announcement) {
                throw new NotFoundException('Announcement not found');
            }

            // Add shelter name to response
            // Handle populated shelterId (can be ObjectId or populated object)
            const announcementAny = announcement as any;
            const shelterIdObj = announcementAny.shelterId;
            let shelterName: string | null = null;
            let shelterIdStr: string | null = null;

            if (shelterIdObj) {
                if (typeof shelterIdObj === 'object' && 'name' in shelterIdObj) {
                    // Populated object
                    shelterName = shelterIdObj.name || null;
                    shelterIdStr = shelterIdObj._id?.toString() || shelterIdObj.toString();
                } else {
                    // Just ObjectId
                    shelterIdStr = shelterIdObj.toString();
                }
            }

            const announcementObj: any = {
                ...announcementAny,
                shelterName,
                shelterId: shelterIdStr,
            };

            return {
                success: true,
                data: announcementObj,
            };
        } catch (error) {
            this.logger.error(`Error fetching announcement: ${error.message}`);
            throw error;
        }
    }

    /**
     * Update an announcement and send emails to recipients
     */
    async update(
        id: string,
        updateAnnouncementDto: UpdateAnnouncementDto,
        shelterId?: string,
    ) {
        try {
            const filter: any = { _id: id };

            if (shelterId) {
                filter.shelterId = new Types.ObjectId(shelterId);
            }

            const announcement = await this.announcementModel
                .findOneAndUpdate(filter, updateAnnouncementDto, { new: true })
                .exec();

            if (!announcement) {
                throw new NotFoundException('Announcement not found');
            }

            // Get shelter's custom email settings if available
            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            const announcementShelterId = announcement.shelterId?.toString() || shelterId;
            if (announcementShelterId) {
                const shelter = await this.shelterModel.findById(announcementShelterId).select('fromEmail fromName').exec();
                if (shelter) {
                    customFromEmail = shelter.fromEmail || undefined;
                    customFromName = shelter.fromName || undefined;
                }
            }

            // Send emails if email list or content was updated
            // Send emails asynchronously in background (queue system) - don't wait for them
            if (updateAnnouncementDto.emails || updateAnnouncementDto.subject || updateAnnouncementDto.message) {
                this.sendAnnouncementEmails(
                    announcement.subject,
                    announcement.message,
                    announcement.emails,
                    customFromEmail,
                    customFromName,
                ).catch(error => {
                    this.logger.error(`Error sending announcement emails in background: ${error.message}`);
                });
            }

            this.logger.log(`Announcement updated: ${id}`);

            return {
                success: true,
                message: 'Announcement updated successfully. Emails are being sent in the background.',
                data: announcement,
            };
        } catch (error) {
            this.logger.error(`Error updating announcement: ${error.message}`);
            throw error;
        }
    }

    /**
     * Delete an announcement
     */
    async remove(id: string, shelterId?: string) {
        try {
            const filter: any = { _id: id };

            if (shelterId) {
                filter.shelterId = new Types.ObjectId(shelterId);
            }

            const announcement = await this.announcementModel
                .findOneAndDelete(filter)
                .exec();

            if (!announcement) {
                throw new NotFoundException('Announcement not found');
            }

            this.logger.log(`Announcement deleted: ${id}`);

            return {
                success: true,
                message: 'Announcement deleted successfully',
            };
        } catch (error) {
            this.logger.error(`Error deleting announcement: ${error.message}`);
            throw error;
        }
    }

    /**
     * Send announcement emails to all recipients
     */
    private async sendAnnouncementEmails(
        subject: string,
        message: string,
        emails: string[],
        fromEmail?: string,
        fromName?: string,
    ) {
        const emailPromises = emails.map((email) =>
            this.emailService.sendAnnouncementEmail(email, subject, message, fromEmail, fromName),
        );

        await Promise.allSettled(emailPromises);
        this.logger.log(`Sent announcement emails to ${emails.length} recipients`);
    }
}
