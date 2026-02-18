import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Announcement, AnnouncementDocument } from './entities/announcement.entity';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EmailService } from '../email/email.service';

@Injectable()
export class AnnouncementsService {
    private readonly logger = new Logger(AnnouncementsService.name);

    constructor(
        @InjectModel(Announcement.name)
        private announcementModel: Model<AnnouncementDocument>,
        @InjectModel(Facility.name)
        private facilityModel: Model<FacilityDocument>,
        private emailService: EmailService,
    ) { }

    /**
     * Create a new announcement and send emails to all recipients
     */
    async create(
        createAnnouncementDto: CreateAnnouncementDto,
        facilityId?: string,
        userId?: string,
    ) {
        try {
            // Create announcement document
            const announcementData: any = {
                ...createAnnouncementDto,
            };

            if (facilityId) {
                announcementData.facilityId = new Types.ObjectId(facilityId);
            }

            if (userId) {
                announcementData.createdBy = new Types.ObjectId(userId);
            }

            const announcement = new this.announcementModel(announcementData);
            const savedAnnouncement = await announcement.save();

            // Get facility's custom email settings if available
            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            if (facilityId) {
                const facility = await this.facilityModel.findById(facilityId).select('fromEmail fromName').exec();
                if (facility) {
                    customFromEmail = facility.fromEmail || undefined;
                    customFromName = facility.fromName || undefined;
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
        facilityId?: string,
        page: number = 1,
        limit: number = 10,
        startDate?: string,
        endDate?: string,
    ) {
        try {
            const filter: any = {};

            // Filter by facility if provided
            if (facilityId) {
                filter.facilityId = new Types.ObjectId(facilityId);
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
                    .populate('facilityId', 'name _id')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean()
                    .exec(),
                this.announcementModel.countDocuments(filter),
            ]);

            // Map announcements to include facility name
            const announcementsWithFacility = announcements.map((announcement: any) => {
                // Handle populated facilityId (can be ObjectId or populated object)
                const facilityIdObj = announcement.facilityId;
                let facilityName: string | null = null;
                let facilityIdStr: string | null = null;

                if (facilityIdObj) {
                    if (typeof facilityIdObj === 'object' && 'name' in facilityIdObj) {
                        // Populated object
                        facilityName = facilityIdObj.name || null;
                        facilityIdStr = facilityIdObj._id?.toString() || facilityIdObj.toString();
                    } else {
                        // Just ObjectId
                        facilityIdStr = facilityIdObj.toString();
                    }
                }

                const announcementObj: any = {
                    ...announcement,
                    facilityName,
                    facilityId: facilityIdStr,
                };
                return announcementObj;
            });

            return {
                success: true,
                data: announcementsWithFacility,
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
    async findOne(id: string, facilityId?: string) {
        try {
            const filter: any = { _id: id };

            if (facilityId) {
                filter.facilityId = new Types.ObjectId(facilityId);
            }

            const announcement = await this.announcementModel
                .findOne(filter)
                .populate('facilityId', 'name _id')
                .lean()
                .exec();

            if (!announcement) {
                throw new NotFoundException('Announcement not found');
            }

            // Add facility name to response
            // Handle populated facilityId (can be ObjectId or populated object)
            const announcementAny = announcement as any;
            const facilityIdObj = announcementAny.facilityId;
            let facilityName: string | null = null;
            let facilityIdStr: string | null = null;

            if (facilityIdObj) {
                if (typeof facilityIdObj === 'object' && 'name' in facilityIdObj) {
                    // Populated object
                    facilityName = facilityIdObj.name || null;
                    facilityIdStr = facilityIdObj._id?.toString() || facilityIdObj.toString();
                } else {
                    // Just ObjectId
                    facilityIdStr = facilityIdObj.toString();
                }
            }

            const announcementObj: any = {
                ...announcementAny,
                facilityName,
                facilityId: facilityIdStr,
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
        facilityId?: string,
    ) {
        try {
            const filter: any = { _id: id };

            if (facilityId) {
                filter.facilityId = new Types.ObjectId(facilityId);
            }

            const announcement = await this.announcementModel
                .findOneAndUpdate(filter, updateAnnouncementDto, { new: true })
                .exec();

            if (!announcement) {
                throw new NotFoundException('Announcement not found');
            }

            // Get facility's custom email settings if available
            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            const announcementFacilityId = announcement.facilityId?.toString() || facilityId;
            if (announcementFacilityId) {
                const facility = await this.facilityModel.findById(announcementFacilityId).select('fromEmail fromName').exec();
                if (facility) {
                    customFromEmail = facility.fromEmail || undefined;
                    customFromName = facility.fromName || undefined;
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
    async remove(id: string, facilityId?: string) {
        try {
            const filter: any = { _id: id };

            if (facilityId) {
                filter.facilityId = new Types.ObjectId(facilityId);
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
