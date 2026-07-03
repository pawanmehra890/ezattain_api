import {
  Injectable,
  NotFoundException,
  Logger,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from "typeorm";
import { Announcement } from "./entities/announcement.entity";
import { AnnouncementHistory } from "./entities/announcement-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { CreateAnnouncementDto } from "./dto/create-announcement.dto";
import { AnnouncementHistoryRecipientDto } from "./dto/announcement-history-recipient.dto";
import { WhatsappAnnouncementRecipientDto } from "./dto/whatsapp-announcement-recipient.dto";
import { UpdateAnnouncementDto } from "./dto/update-announcement.dto";
import { EmailService } from "../email/email.service";
import { SmsService } from "../sms/sms.service";
import {
  CompanyListScope,
  JwtUserLike,
  buildCompanyScopeWhere,
  resolveCompanyIdForInsert,
  withCompanyId,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class AnnouncementsService {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(
    @InjectRepository(Announcement)
    private announcementRepo: Repository<Announcement>,
    @InjectRepository(AnnouncementHistory)
    private historyRepo: Repository<AnnouncementHistory>,
    @InjectRepository(Shelter)
    private shelterRepo: Repository<Shelter>,
    @InjectRepository(AuthUser)
    private authUserRepo: Repository<AuthUser>,
    private emailService: EmailService,
    private smsService: SmsService,
  ) {}

  async create(
    createAnnouncementDto: CreateAnnouncementDto,
    shelterId?: string,
    userId?: string,
    user?: JwtUserLike,
  ) {
    try {
      const sendEmail = createAnnouncementDto.sendEmail ?? true;
      const sendSms = createAnnouncementDto.sendSms ?? false;
      const sendWhatsapp = createAnnouncementDto.sendWhatsapp ?? false;

      if (!sendEmail && !sendSms && !sendWhatsapp) {
        throw new BadRequestException(
          "Select at least one delivery channel (email, SMS, or WhatsApp)",
        );
      }
      const smsRecipients = this.resolveSmsRecipients(createAnnouncementDto);
      if (sendSms && smsRecipients.length === 0) {
        throw new BadRequestException(
          "No phone numbers provided for SMS delivery",
        );
      }
      if (
        sendWhatsapp &&
        (!createAnnouncementDto.whatsappRecipients ||
          createAnnouncementDto.whatsappRecipients.length === 0)
      ) {
        throw new BadRequestException(
          "No verified WhatsApp numbers provided for WhatsApp delivery",
        );
      }

      const companyId = await resolveCompanyIdForInsert(
        this.shelterRepo,
        user,
        shelterId,
      );
      const phones = sendSms ? smsRecipients.map((r) => r.phone) : [];
      const whatsappNumbers = sendWhatsapp
        ? (createAnnouncementDto.whatsappRecipients || []).map((r) => r.phone)
        : [];

      const announcement = this.announcementRepo.create(
        withCompanyId(
          {
            subject: createAnnouncementDto.subject,
            message: createAnnouncementDto.message,
            emails: createAnnouncementDto.emails,
            phones,
            whatsappNumbers,
            shelterId: shelterId || undefined,
            createdBy: userId || undefined,
          },
          companyId,
        ),
      );
      const saved = await this.announcementRepo.save(announcement);

      if (createAnnouncementDto.historyRecipients?.length) {
        await this.saveAnnouncementHistory(
          saved.id,
          createAnnouncementDto.historyRecipients,
          userId,
        );
      }

      const effectiveShelterId = shelterId || createAnnouncementDto.shelterId;
      let customFromEmail: string | undefined;
      let customFromName: string | undefined;
      let facilityName = createAnnouncementDto.facilityName?.trim() || "";
      let companyName = createAnnouncementDto.companyName?.trim() || "";

      if (effectiveShelterId) {
        const raw = await this.shelterRepo
          .createQueryBuilder("s")
          .leftJoin("auth_users", "au", "au.id = s.company_id")
          .select(["s.name", "s.fromEmail", "s.fromName"])
          .addSelect(
            "TRIM(CONCAT(COALESCE(au.firstName, ''), ' ', COALESCE(au.lastName, '')))",
            "companyName",
          )
          .where("s.id = :id", { id: effectiveShelterId })
          .getRawOne();

        if (raw) {
          if (!facilityName) facilityName = raw.s_name || "";
          if (!companyName) {
            companyName = (raw.companyName || raw.s_fromName || "").trim();
          }
          customFromEmail = raw.s_fromEmail || undefined;
          customFromName = raw.s_fromName || undefined;
        }
      }

      if (!facilityName) facilityName = "Facility";
      if (!companyName) companyName = "Your care team";

      const delivery = await this.deliverAnnouncement(
        createAnnouncementDto.subject,
        createAnnouncementDto.message,
        createAnnouncementDto.emails,
        smsRecipients,
        createAnnouncementDto.whatsappRecipients || [],
        sendEmail,
        sendSms,
        sendWhatsapp,
        facilityName,
        companyName,
        customFromEmail,
        customFromName,
      );

      const channels = [
        sendEmail && "email",
        sendSms && "SMS",
        sendWhatsapp && "WhatsApp",
      ]
        .filter(Boolean)
        .join(" and ");
      let responseMessage = `Announcement created successfully. Notifications sent via ${channels}.`;
      if (sendWhatsapp) {
        responseMessage += ` WhatsApp: ${delivery.whatsappDelivered} delivered`;
        if (delivery.whatsappFailed > 0) {
          responseMessage += `, ${delivery.whatsappFailed} failed (marketing template requires WhatsApp opt-in)`;
          if (delivery.smsFallback > 0) {
            responseMessage += ` — ${delivery.smsFallback} sent via SMS instead`;
          }
        }
        responseMessage += ".";
      }

      this.logger.log(`Announcement created: ${saved.id}`);
      return {
        success: true,
        message: responseMessage,
        data: saved,
        delivery: sendWhatsapp
          ? {
              whatsappDelivered: delivery.whatsappDelivered,
              whatsappFailed: delivery.whatsappFailed,
              smsFallback: delivery.smsFallback,
            }
          : undefined,
      };
    } catch (error) {
      this.logger.error(`Error creating announcement: ${error.message}`);
      throw error;
    }
  }

  async findAll(
    scope: CompanyListScope = {},
    page = 1,
    limit = 10,
    startDate?: string,
    endDate?: string,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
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

      const ANN_SORT_COLS: Record<string, any> = {
        createdAt: { createdAt: sortOrder },
        subject: { subject: sortOrder },
        shelterId: { shelterId: sortOrder },
      };
      const sortOpt = ANN_SORT_COLS[sortBy || ""] || { createdAt: sortOrder };
      const [announcements, total] = await this.announcementRepo.findAndCount({
        where,
        order: sortOpt,
        skip: (page - 1) * limit,
        take: limit,
      });

      // Fetch shelter names in batch
      const shelterIds = [
        ...new Set(announcements.map((a) => a.shelterId).filter(Boolean)),
      ];
      const shelters = shelterIds.length
        ? await this.shelterRepo.find({
            where: shelterIds.map((id) => ({ id })),
            select: ["id", "name", "code"],
          })
        : [];
      const shelterMap = Object.fromEntries(
        shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
      );

      // Fetch creator names from auth_users in batch (createdBy = auth_users.id)
      const createdByIds = [
        ...new Set(announcements.map((a) => a.createdBy).filter(Boolean)),
      ] as string[];
      const creators = createdByIds.length
        ? await this.authUserRepo.find({
            where: createdByIds.map((id) => ({ id })),
            select: ["id", "firstName", "lastName", "email"],
          })
        : [];
      const creatorMap = Object.fromEntries(
        creators.map((u) => [
          u.id,
          `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email || null,
        ]),
      );

      const data = announcements.map((a) => {
        const shelter = a.shelterId ? shelterMap[a.shelterId] : null;
        return {
          ...a,
          shelterName: shelter?.name ?? null,
          shelterCode: shelter?.code ?? null,
          createdByName: a.createdBy ? (creatorMap[a.createdBy] ?? null) : null,
        };
      });

      return {
        success: true,
        data,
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

  async findOne(id: string, scope: CompanyListScope = {}) {
    try {
      const where: any = { id, ...buildCompanyScopeWhere(scope) };
      const announcement = await this.announcementRepo.findOne({ where });
      if (!announcement) throw new NotFoundException("Announcement not found");

      let shelterName: string | null = null;
      if (announcement.shelterId) {
        const shelter = await this.shelterRepo.findOne({
          where: { id: announcement.shelterId },
          select: ["name"],
        });
        shelterName = shelter?.name ?? null;
      }

      let createdByName: string | null = null;
      if (announcement.createdBy) {
        const creator = await this.authUserRepo.findOne({
          where: { id: announcement.createdBy },
          select: ["firstName", "lastName", "email"],
        });
        if (creator) {
          createdByName =
            `${creator.firstName ?? ""} ${creator.lastName ?? ""}`.trim() ||
            creator.email ||
            null;
        }
      }
      return {
        success: true,
        data: { ...announcement, shelterName, createdByName },
      };
    } catch (error) {
      this.logger.error(`Error fetching announcement: ${error.message}`);
      throw error;
    }
  }

  async findAllHistory(
    scope: CompanyListScope = {},
    page = 1,
    limit = 15,
    startDate?: string,
    endDate?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
    announcementId?: string,
  ) {
    try {
      const qb = this.historyRepo
        .createQueryBuilder("h")
        .innerJoinAndSelect("h.announcement", "a");

      if (announcementId) {
        qb.andWhere("h.announcementId = :announcementId", { announcementId });
      }

      const scopeWhere = buildCompanyScopeWhere(scope);
      if (scopeWhere.companyId) {
        qb.andWhere("a.company_id = :companyId", {
          companyId: scopeWhere.companyId,
        });
      }
      if (scopeWhere.shelterId) {
        qb.andWhere("a.shelterId = :shelterId", {
          shelterId: scopeWhere.shelterId,
        });
      }

      if (startDate && endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        qb.andWhere("h.createdAt BETWEEN :startDate AND :endDate", {
          startDate: new Date(startDate),
          endDate: end,
        });
      } else if (startDate) {
        qb.andWhere("h.createdAt >= :startDate", {
          startDate: new Date(startDate),
        });
      } else if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        qb.andWhere("h.createdAt <= :endDate", { endDate: end });
      }

      qb.orderBy("h.createdAt", sortOrder)
        .skip((page - 1) * limit)
        .take(limit);

      const [rows, total] = await qb.getManyAndCount();

      const senderIds = [
        ...new Set(rows.map((r) => r.sentBy).filter(Boolean)),
      ] as string[];
      const senders = senderIds.length
        ? await this.authUserRepo.find({
            where: senderIds.map((id) => ({ id })),
            select: ["id", "firstName", "lastName", "email"],
          })
        : [];
      const senderMap = Object.fromEntries(
        senders.map((u) => [
          u.id,
          `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email || null,
        ]),
      );

      const data = rows.map((row) => ({
        id: row.id,
        announcementId: row.announcementId,
        subject: row.announcement?.subject ?? "",
        message: row.announcement?.message ?? "",
        recipientsType: row.recipientsType,
        recipientName: row.recipientName ?? null,
        email: row.email ?? null,
        phoneNumber: row.phoneNumber ?? null,
        whatsappNumber: row.whatsappNumber ?? null,
        sentOn: row.createdAt,
        sentBy: row.sentBy ?? null,
        sentByName: row.sentBy ? (senderMap[row.sentBy] ?? null) : null,
      }));

      return {
        success: true,
        data,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      this.logger.error(
        `Error fetching announcement history: ${error.message}`,
      );
      throw error;
    }
  }

  async update(
    id: string,
    updateAnnouncementDto: UpdateAnnouncementDto,
    scope: CompanyListScope = {},
  ) {
    try {
      const where: any = { id, ...buildCompanyScopeWhere(scope) };
      const announcement = await this.announcementRepo.findOne({ where });
      if (!announcement) throw new NotFoundException("Announcement not found");

      Object.assign(announcement, updateAnnouncementDto);
      const updated = await this.announcementRepo.save(announcement);

      let customFromEmail: string | undefined;
      let customFromName: string | undefined;
      const sid = updated.shelterId || scope.shelterId;
      if (sid) {
        const shelter = await this.shelterRepo.findOne({
          where: { id: sid },
          select: ["fromEmail", "fromName"],
        });
        if (shelter) {
          customFromEmail = shelter.fromEmail || undefined;
          customFromName = shelter.fromName || undefined;
        }
      }

      if (
        updateAnnouncementDto.emails ||
        updateAnnouncementDto.subject ||
        updateAnnouncementDto.message
      ) {
        this.sendAnnouncementEmails(
          updated.subject,
          updated.message,
          updated.emails,
          customFromEmail,
          customFromName,
        ).catch((error) =>
          this.logger.error(
            `Error sending announcement emails: ${error.message}`,
          ),
        );
      }

      this.logger.log(`Announcement updated: ${id}`);
      return {
        success: true,
        message:
          "Announcement updated successfully. Emails are being sent in the background.",
        data: updated,
      };
    } catch (error) {
      this.logger.error(`Error updating announcement: ${error.message}`);
      throw error;
    }
  }

  async remove(id: string, scope: CompanyListScope = {}) {
    try {
      const where: any = { id, ...buildCompanyScopeWhere(scope) };
      const announcement = await this.announcementRepo.findOne({ where });
      if (!announcement) throw new NotFoundException("Announcement not found");
      await this.announcementRepo.remove(announcement);
      this.logger.log(`Announcement deleted: ${id}`);
      return { success: true, message: "Announcement deleted successfully" };
    } catch (error) {
      this.logger.error(`Error deleting announcement: ${error.message}`);
      throw error;
    }
  }

  private buildAnnouncementSmsText(
    recipientName: string,
    subject: string,
    message: string,
  ): string {
    return `Dear ${recipientName},\n${subject}\n${message}\nEzattain`;
  }

  private resolveSmsRecipients(
    dto: CreateAnnouncementDto,
  ): WhatsappAnnouncementRecipientDto[] {
    if (dto.smsRecipients?.length) {
      return dto.smsRecipients;
    }
    return (dto.phones || []).map((phone) => ({
      phone,
      recipientName: "Customer",
    }));
  }

  private async deliverAnnouncement(
    subject: string,
    message: string,
    emails: string[],
    smsRecipients: WhatsappAnnouncementRecipientDto[],
    whatsappRecipients: WhatsappAnnouncementRecipientDto[],
    sendEmail: boolean,
    sendSms: boolean,
    sendWhatsapp: boolean,
    facilityName: string,
    companyName: string,
    fromEmail?: string,
    fromName?: string,
  ): Promise<{
    whatsappDelivered: number;
    whatsappFailed: number;
    smsFallback: number;
  }> {
    const whatsappMessage = message;
    let whatsappDelivered = 0;
    let whatsappFailed = 0;
    let smsFallback = 0;

    const tasks: Promise<unknown>[] = [];
    if (sendEmail) {
      tasks.push(
        ...emails.map((email) =>
          this.emailService.sendAnnouncementEmail(
            email,
            subject,
            message,
            fromEmail,
            fromName,
          ),
        ),
      );
    }
    if (sendSms) {
      tasks.push(
        ...smsRecipients.map((recipient) =>
          this.smsService.sendAnnouncement(
            recipient.phone,
            this.buildAnnouncementSmsText(
              recipient.recipientName,
              subject,
              message,
            ),
          ),
        ),
      );
    }
    await Promise.allSettled(tasks);

    if (sendEmail)
      this.logger.log(
        `Sent announcement emails to ${emails.length} recipients`,
      );
    if (sendSms)
      this.logger.log(
        `Sent announcement SMS to ${smsRecipients.length} recipients`,
      );

    if (sendWhatsapp) {
      for (const recipient of whatsappRecipients) {
        const result = await this.smsService.sendWhatsappAnnouncement(
          recipient.phone,
          {
            recipientName: recipient.recipientName,
            facilityName,
            message: whatsappMessage,
            companyName,
          },
        );

        if (result.success) {
          whatsappDelivered++;
          continue;
        }

        whatsappFailed++;
        this.logger.warn(
          `WhatsApp announcement failed for ${recipient.phone} (${recipient.recipientName}): ${result.error || result.status}`,
        );

        if (!sendSms) {
          const smsResult = await this.smsService.sendAnnouncement(
            recipient.phone,
            this.buildAnnouncementSmsText(
              recipient.recipientName,
              subject,
              message,
            ),
          );
          if (smsResult.success) {
            smsFallback++;
            this.logger.log(
              `SMS fallback sent to ${recipient.phone} after WhatsApp failure`,
            );
          }
        }
      }
      this.logger.log(
        `WhatsApp announcements: ${whatsappDelivered} delivered, ${whatsappFailed} failed, ${smsFallback} SMS fallbacks`,
      );
    }

    return { whatsappDelivered, whatsappFailed, smsFallback };
  }

  private async sendAnnouncementEmails(
    subject: string,
    message: string,
    emails: string[],
    fromEmail?: string,
    fromName?: string,
  ) {
    await this.deliverAnnouncement(
      subject,
      message,
      emails,
      [],
      [],
      true,
      false,
      false,
      "Facility",
      "Management Team",
      fromEmail,
      fromName,
    );
  }

  private async saveAnnouncementHistory(
    announcementId: string,
    recipients: AnnouncementHistoryRecipientDto[],
    sentBy?: string,
  ) {
    const rows = recipients.map((recipient) =>
      this.historyRepo.create({
        announcementId,
        recipientsType: recipient.recipientsType,
        recipientName: recipient.recipientName?.trim() || undefined,
        email: recipient.email?.trim() || undefined,
        phoneNumber: recipient.phoneNumber?.trim() || undefined,
        whatsappNumber: recipient.whatsappNumber?.trim() || undefined,
        sentBy: sentBy || undefined,
      }),
    );
    if (rows.length) {
      await this.historyRepo.save(rows);
    }
  }
}
