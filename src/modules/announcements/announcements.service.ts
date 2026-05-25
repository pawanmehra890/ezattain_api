import { Injectable, NotFoundException, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Announcement } from './entities/announcement.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { UpdateAnnouncementDto } from './dto/update-announcement.dto';
import { EmailService } from '../email/email.service';
import { SmsService } from '../sms/sms.service';
import {
  CompanyListScope,
  JwtUserLike,
  buildCompanyScopeWhere,
  resolveCompanyIdForInsert,
  withCompanyId,
} from '../../common/utils/company-scope.utils';

@Injectable()
export class AnnouncementsService {
    private readonly logger = new Logger(AnnouncementsService.name);

    constructor(
        @InjectRepository(Announcement)
        private announcementRepo: Repository<Announcement>,
        @InjectRepository(Shelter)
        private shelterRepo: Repository<Shelter>,
        private emailService: EmailService,
        private smsService: SmsService,
    ) { }

    async create(createAnnouncementDto: CreateAnnouncementDto, shelterId?: string, userId?: string, user?: JwtUserLike) {
        try {
            const sendEmail = createAnnouncementDto.sendEmail ?? true;
            const sendSms = createAnnouncementDto.sendSms ?? false;

            if (!sendEmail && !sendSms) {
                throw new BadRequestException('Select at least one delivery channel (email or SMS)');
            }
            if (sendSms && (!createAnnouncementDto.phones || createAnnouncementDto.phones.length === 0)) {
                throw new BadRequestException('No phone numbers provided for SMS delivery');
            }

            const companyId = await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId);
            const announcement = this.announcementRepo.create(withCompanyId({
                subject: createAnnouncementDto.subject,
                message: createAnnouncementDto.message,
                emails: createAnnouncementDto.emails,
                shelterId: shelterId || undefined,
                createdBy: userId || undefined,
            }, companyId));
            const saved = await this.announcementRepo.save(announcement);

            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            if (shelterId) {
                const shelter = await this.shelterRepo.findOne({ where: { id: shelterId }, select: ['fromEmail', 'fromName'] });
                if (shelter) {
                    customFromEmail = shelter.fromEmail || undefined;
                    customFromName = shelter.fromName || undefined;
                }
            }

            this.deliverAnnouncement(
                createAnnouncementDto.subject,
                createAnnouncementDto.message,
                createAnnouncementDto.emails,
                createAnnouncementDto.phones || [],
                sendEmail,
                sendSms,
                customFromEmail,
                customFromName,
            ).catch(error => this.logger.error(`Error sending announcement notifications: ${error.message}`));

            const channels = [sendEmail && 'email', sendSms && 'SMS'].filter(Boolean).join(' and ');
            this.logger.log(`Announcement created: ${saved.id}`);
            return { success: true, message: `Announcement created successfully. Notifications are being sent via ${channels}.`, data: saved };
        } catch (error) {
            this.logger.error(`Error creating announcement: ${error.message}`);
            throw error;
        }
    }

    async findAll(scope: CompanyListScope = {}, page = 1, limit = 10, startDate?: string, endDate?: string, sortBy?: string, sortOrder: 'ASC' | 'DESC' = 'DESC') {
        try {
            const where: any = { ...buildCompanyScopeWhere(scope) };

            if (startDate && endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                where.createdAt = Between(new Date(startDate), end);
            } else if (startDate) {
                where.createdAt = MoreThanOrEqual(new Date(startDate));
            } else if (endDate) {
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                where.createdAt = LessThanOrEqual(end);
            }

            const ANN_SORT_COLS: Record<string, any> = { createdAt: { createdAt: sortOrder }, subject: { subject: sortOrder }, shelterId: { shelterId: sortOrder } };
            const sortOpt = ANN_SORT_COLS[sortBy || ''] || { createdAt: sortOrder };
            const [announcements, total] = await this.announcementRepo.findAndCount({
                where,
                order: sortOpt,
                skip: (page - 1) * limit,
                take: limit,
            });

            // Fetch shelter names in batch
            const shelterIds = [...new Set(announcements.map(a => a.shelterId).filter(Boolean))];
            const shelters = shelterIds.length
                ? await this.shelterRepo.find({ where: shelterIds.map(id => ({ id })), select: ['id', 'name'] })
                : [];
            const shelterMap = Object.fromEntries(shelters.map(s => [s.id, s.name]));

            const data = announcements.map(a => ({ ...a, shelterName: a.shelterId ? shelterMap[a.shelterId] ?? null : null }));

            return { success: true, data, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } };
        } catch (error) {
            this.logger.error(`Error fetching announcements: ${error.message}`);
            throw error;
        }
    }

    async findOne(id: string, scope: CompanyListScope = {}) {
        try {
            const where: any = { id, ...buildCompanyScopeWhere(scope) };
            const announcement = await this.announcementRepo.findOne({ where });
            if (!announcement) throw new NotFoundException('Announcement not found');

            let shelterName: string | null = null;
            if (announcement.shelterId) {
                const shelter = await this.shelterRepo.findOne({ where: { id: announcement.shelterId }, select: ['name'] });
                shelterName = shelter?.name ?? null;
            }
            return { success: true, data: { ...announcement, shelterName } };
        } catch (error) {
            this.logger.error(`Error fetching announcement: ${error.message}`);
            throw error;
        }
    }

    async update(id: string, updateAnnouncementDto: UpdateAnnouncementDto, scope: CompanyListScope = {}) {
        try {
            const where: any = { id, ...buildCompanyScopeWhere(scope) };
            const announcement = await this.announcementRepo.findOne({ where });
            if (!announcement) throw new NotFoundException('Announcement not found');

            Object.assign(announcement, updateAnnouncementDto);
            const updated = await this.announcementRepo.save(announcement);

            let customFromEmail: string | undefined;
            let customFromName: string | undefined;
            const sid = updated.shelterId || scope.shelterId;
            if (sid) {
                const shelter = await this.shelterRepo.findOne({ where: { id: sid }, select: ['fromEmail', 'fromName'] });
                if (shelter) {
                    customFromEmail = shelter.fromEmail || undefined;
                    customFromName = shelter.fromName || undefined;
                }
            }

            if (updateAnnouncementDto.emails || updateAnnouncementDto.subject || updateAnnouncementDto.message) {
                this.sendAnnouncementEmails(updated.subject, updated.message, updated.emails, customFromEmail, customFromName)
                    .catch(error => this.logger.error(`Error sending announcement emails: ${error.message}`));
            }

            this.logger.log(`Announcement updated: ${id}`);
            return { success: true, message: 'Announcement updated successfully. Emails are being sent in the background.', data: updated };
        } catch (error) {
            this.logger.error(`Error updating announcement: ${error.message}`);
            throw error;
        }
    }

    async remove(id: string, scope: CompanyListScope = {}) {
        try {
            const where: any = { id, ...buildCompanyScopeWhere(scope) };
            const announcement = await this.announcementRepo.findOne({ where });
            if (!announcement) throw new NotFoundException('Announcement not found');
            await this.announcementRepo.remove(announcement);
            this.logger.log(`Announcement deleted: ${id}`);
            return { success: true, message: 'Announcement deleted successfully' };
        } catch (error) {
            this.logger.error(`Error deleting announcement: ${error.message}`);
            throw error;
        }
    }

    private async deliverAnnouncement(
        subject: string,
        message: string,
        emails: string[],
        phones: string[],
        sendEmail: boolean,
        sendSms: boolean,
        fromEmail?: string,
        fromName?: string,
    ) {
        const tasks: Promise<unknown>[] = [];

        if (sendEmail) {
            tasks.push(...emails.map(email =>
                this.emailService.sendAnnouncementEmail(email, subject, message, fromEmail, fromName),
            ));
        }

        if (sendSms) {
            const smsText = `${subject}\n\n${message}`;
            tasks.push(...phones.map(phone => this.smsService.sendAnnouncement(phone, smsText)));
        }

        await Promise.allSettled(tasks);

        if (sendEmail) this.logger.log(`Sent announcement emails to ${emails.length} recipients`);
        if (sendSms) this.logger.log(`Sent announcement SMS to ${phones.length} recipients`);
    }

    private async sendAnnouncementEmails(subject: string, message: string, emails: string[], fromEmail?: string, fromName?: string) {
        await this.deliverAnnouncement(subject, message, emails, [], true, false, fromEmail, fromName);
    }
}
