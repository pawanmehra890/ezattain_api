import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import {
  AdminNotification,
  AdminNotificationType,
} from "./entities/admin-notification.entity";
import { CompanyRegistrationRequest } from "../auth/entities/company-registration-request.entity";
import { Shelter } from "../shelters/entities/shelter.entity";

export interface CreateAdminNotificationInput {
  type: AdminNotificationType;
  title: string;
  message: string;
  companyId?: string;
  shelterId?: string;
  referenceId?: string;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AdminNotificationsService {
  private readonly logger = new Logger(AdminNotificationsService.name);

  constructor(
    @InjectRepository(AdminNotification)
    private readonly notificationRepo: Repository<AdminNotification>,
    @InjectRepository(CompanyRegistrationRequest)
    private readonly companyRegistrationRepo: Repository<CompanyRegistrationRequest>,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  private async resolveCompanyName(
    companyId?: string,
  ): Promise<string | undefined> {
    if (!companyId) return undefined;

    const registration = await this.companyRegistrationRepo.findOne({
      where: { authUserId: companyId },
      select: ["companyName"],
    });
    if (registration?.companyName) return registration.companyName;

    return undefined;
  }

  private async resolveShelterName(
    shelterId?: string,
  ): Promise<string | undefined> {
    if (!shelterId) return undefined;

    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
      select: ["name"],
    });
    return shelter?.name;
  }

  async create(
    input: CreateAdminNotificationInput,
  ): Promise<AdminNotification> {
    const [companyName, shelterName] = await Promise.all([
      this.resolveCompanyName(input.companyId),
      this.resolveShelterName(input.shelterId),
    ]);

    const notification = this.notificationRepo.create({
      type: input.type,
      title: input.title,
      message: input.message,
      companyId: input.companyId,
      companyName,
      shelterId: input.shelterId,
      shelterName,
      referenceId: input.referenceId,
      metadata: input.metadata ?? {},
      isRead: false,
    });

    return this.notificationRepo.save(notification);
  }

  async notifyFacilityCreated(
    shelter: Pick<Shelter, "id" | "name" | "companyId">,
  ): Promise<void> {
    if (!shelter.companyId) return;

    try {
      const companyName = await this.resolveCompanyName(shelter.companyId);
      const label = companyName || "A company";
      await this.create({
        type: "facility_created",
        title: "New facility created",
        message: `${label} created facility "${shelter.name}".`,
        companyId: shelter.companyId,
        shelterId: shelter.id,
        referenceId: shelter.id,
        metadata: { facilityName: shelter.name },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to save facility_created notification: ${error.message}`,
      );
    }
  }

  async notifyDeviceDeleteRequested(params: {
    companyId?: string;
    shelterId: string;
    shelterName: string;
    deviceId: string;
    deviceName: string;
    deviceSeries: string;
  }): Promise<void> {
    try {
      const companyName = await this.resolveCompanyName(params.companyId);
      const label = companyName || "A company";
      await this.create({
        type: "device_delete_requested",
        title: "Device delete requested",
        message: `${label} requested deletion of device "${params.deviceName}" (${params.deviceSeries}) at ${params.shelterName}.`,
        companyId: params.companyId,
        shelterId: params.shelterId,
        referenceId: params.deviceId,
        metadata: {
          deviceName: params.deviceName,
          deviceSeries: params.deviceSeries,
          shelterName: params.shelterName,
        },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to save device_delete_requested notification: ${error.message}`,
      );
    }
  }

  async notifyDepartmentsCreated(params: {
    companyId: string;
    shelterId: string;
    departmentNames: string[];
    referenceIds: string[];
  }): Promise<void> {
    try {
      const shelterName = await this.resolveShelterName(params.shelterId);
      const companyName = await this.resolveCompanyName(params.companyId);
      const label = companyName || "A company";
      const namesPreview = params.departmentNames.slice(0, 3).join(", ");
      const extraCount =
        params.departmentNames.length > 3
          ? ` and ${params.departmentNames.length - 3} more`
          : "";

      await this.create({
        type: "department_created",
        title: "New departments created",
        message: `${label} created ${params.departmentNames.length} department(s)${shelterName ? ` for ${shelterName}` : ""}: ${namesPreview}${extraCount}.`,
        companyId: params.companyId,
        shelterId: params.shelterId,
        referenceId: params.referenceIds[0],
        metadata: {
          departmentNames: params.departmentNames,
          departmentIds: params.referenceIds,
          count: params.departmentNames.length,
        },
      });
    } catch (error: any) {
      this.logger.error(
        `Failed to save department_created notification: ${error.message}`,
      );
    }
  }

  async findAll(page = 1, limit = 20) {
    const [data, total] = await this.notificationRepo.findAndCount({
      order: { createdAt: "DESC" },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      statusCode: 200,
      success: true,
      message: "Notifications fetched successfully",
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async getUnreadCount(): Promise<number> {
    return this.notificationRepo.count({ where: { isRead: false } });
  }

  async markAsRead(id: string) {
    const notification = await this.notificationRepo.findOne({ where: { id } });
    if (!notification) throw new NotFoundException("Notification not found");

    if (!notification.isRead) {
      notification.isRead = true;
      await this.notificationRepo.save(notification);
    }

    return {
      statusCode: 200,
      success: true,
      message: "Notification marked as read",
      data: notification,
    };
  }

  async markAllAsRead() {
    await this.notificationRepo.update({ isRead: false }, { isRead: true });
    return {
      statusCode: 200,
      success: true,
      message: "All notifications marked as read",
    };
  }
}
