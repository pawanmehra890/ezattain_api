import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, Like, In, SelectQueryBuilder } from "typeorm";
import { WorkOrder } from "./entities/work-order.entity";
import { WorkOrderHistory } from "./entities/work-order-history.entity";
import { CreateWorkOrderDto } from "./dto/create-work-order.dto";
import { UpdateWorkOrderDto } from "./dto/update-work-order.dto";
import { SendWorkOrderEmailDto } from "./dto/send-work-order-email.dto";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmailService } from "../email/email.service";
import { WorkOrderEmailService } from "./work-order-email-template.service";
import { WorkOrderCategoryService } from "./work-order-category.service";
import {
  CompanyListScope,
  applyShelterLinkedCompanyScopeToQueryBuilder,
  buildCompanyScopeWhere,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class WorkOrdersService {
  private readonly logger = new Logger(WorkOrdersService.name);

  constructor(
    @InjectRepository(WorkOrder) private workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderHistory)
    private historyRepo: Repository<WorkOrderHistory>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    private readonly emailService: EmailService,
    private readonly workOrderEmailService: WorkOrderEmailService,
    private readonly workOrderCategoryService: WorkOrderCategoryService,
  ) {}

  private async sendWorkOrderEmails(
    workOrderId: string,
    shelterId: string,
    specifiedEmails?: string[],
  ) {
    const result = {
      success: true,
      totalEmails: 0,
      sent: 0,
      failed: 0,
      results: [] as any[],
    };
    try {
      const workOrder = await this.workOrderRepo.findOne({
        where: { id: workOrderId },
      });
      if (!workOrder) return result;

      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });

      let categoryName: string | null = null;
      if (workOrder.categoryId) {
        try {
          const cat = await this.workOrderCategoryService.findOne(
            workOrder.categoryId,
            shelterId,
          );
          categoryName = cat.name || null;
        } catch {}
      }

      const activeEmails: string[] = specifiedEmails?.length
        ? specifiedEmails
        : await this.workOrderEmailService.findActiveEmailsByCategory(
            shelterId,
            workOrder.categoryId || undefined,
          );

      if (!activeEmails.length) return result;
      result.totalEmails = activeEmails.length;

      const woData = {
        title: workOrder.title,
        category: categoryName || undefined,
        shelter: shelter?.name,
        floor: workOrder.floor,
        roomNo: workOrder.roomNo,
        bedNo: workOrder.bedNo,
        status: (workOrder as any).status,
        priority: (workOrder as any).priority,
        description: (workOrder as any).description,
        mode: "updated" as const,
      };
      const emailPromises = activeEmails.map(async (email) => {
        try {
          const r = await this.emailService.sendWorkOrderUpdatedEmail(
            email,
            woData,
            shelter?.fromEmail || undefined,
            shelter?.fromName || undefined,
          );
          if (r.success) {
            result.sent++;
            result.results.push({ email, success: true });
          } else {
            result.failed++;
            result.results.push({ email, success: false, error: r.error });
          }
        } catch (err: any) {
          result.failed++;
          result.results.push({ email, success: false, error: err.message });
        }
      });
      await Promise.all(emailPromises);
      result.success = result.failed === 0;
    } catch (error: any) {
      this.logger.error(
        `Error sending emails for work order ${workOrderId}: ${error.message}`,
      );
      result.success = false;
    }
    return result;
  }

  async create(
    createWorkOrderDto: CreateWorkOrderDto,
    shelterId: string,
    employeeId?: string,
    companyId?: string,
  ) {
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);
    const resolvedCompanyId = companyId || shelter.companyId || undefined;
    if (!shelter.isActive || shelter.isDeleted)
      throw new BadRequestException("Shelter is inactive or deleted");

    // Generate work order number
    const shelterCode =
      (shelter.code || "WO").replace(/[^a-zA-Z0-9]/g, "") || "WO";
    const prefix = `WO${shelterCode}-`;
    const latest = await this.workOrderRepo
      .createQueryBuilder("wo")
      .where("wo.shelterId = :shelterId", { shelterId })
      .andWhere("wo.workOrderNumber LIKE :prefix", { prefix: `${prefix}%` })
      .orderBy("wo.workOrderNumber", "DESC")
      .select(["wo.workOrderNumber"])
      .getOne();
    let nextSeq = 1;
    if (latest?.workOrderNumber) {
      const match = latest.workOrderNumber.match(/-(\d+)$/);
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }
    const workOrderNumber = `${prefix}${String(nextSeq).padStart(6, "0")}`;

    if (createWorkOrderDto.categoryId) {
      try {
        await this.workOrderCategoryService.findOne(
          createWorkOrderDto.categoryId,
          shelterId,
        );
      } catch (error) {
        if (error instanceof NotFoundException)
          throw new BadRequestException(
            `Category with ID ${createWorkOrderDto.categoryId} not found or does not belong to this shelter`,
          );
        throw error;
      }
    }

    const workOrder = this.workOrderRepo.create({
      ...createWorkOrderDto,
      workOrderNumber,
      requestDate: new Date(createWorkOrderDto.requestDate),
      shelterId,
      status: "pending",
      createdBy: employeeId || undefined,
      ...(resolvedCompanyId ? { companyId: resolvedCompanyId } : {}),
    });
    const saved = await this.workOrderRepo.save(workOrder);
    this.logger.log(`Work order created: ${saved.id} for shelter ${shelterId}`);

    this.sendWorkOrderEmails(
      saved.id,
      shelterId,
      createWorkOrderDto.emails,
    ).catch((err) =>
      this.logger.error(`Error sending work order emails: ${err.message}`),
    );

    return saved;
  }

  async findAll(
    scope: CompanyListScope = {},
    page = 1,
    limit = 10,
    startDate?: string,
    endDate?: string,
    employeeId?: string,
    status?: string,
    priority?: string,
    search?: string,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    const WO_SORT_COLS: Record<string, string> = {
      requestDate: "wo.requestDate",
      createdAt: "wo.createdAt",
      title: "wo.title",
      status: "wo.status",
      priorityLevel: "wo.priorityLevel",
      workOrderNumber: "wo.workOrderNumber",
      roomNo: "wo.roomNo",
    };
    const qb = this.workOrderRepo
      .createQueryBuilder("wo")
      .orderBy(WO_SORT_COLS[sortBy || ""] || "wo.createdAt", sortOrder);
    applyShelterLinkedCompanyScopeToQueryBuilder(qb, "wo", scope);
    if (employeeId) qb.andWhere("wo.createdBy = :employeeId", { employeeId });
    if (startDate) {
      const s = new Date(startDate);
      s.setHours(0, 0, 0, 0);
      qb.andWhere("wo.requestDate >= :s", { s });
    }
    if (endDate) {
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);
      qb.andWhere("wo.requestDate <= :e", { e });
    }
    if (status) qb.andWhere("wo.status = :status", { status });
    if (priority) qb.andWhere("wo.priorityLevel = :priority", { priority });
    if (search) {
      this.applyWorkOrderSearch(qb, search);
    }
    const [data, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const shelterIds = [
      ...new Set(data.map((wo) => wo.shelterId).filter(Boolean)),
    ];
    const shelters = shelterIds.length
      ? await this.shelterRepo.find({
          where: { id: In(shelterIds) },
          select: ["id", "name", "code"],
        })
      : [];
    const shelterMap = new Map(
      shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
    );
    const enrichedData = data.map((wo) => {
      const shelter = wo.shelterId ? shelterMap.get(wo.shelterId) : null;
      return {
        ...wo,
        shelterName: shelter?.name ?? null,
        shelterCode: shelter?.code ?? null,
      };
    });

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: enrichedData,
    };
  }

  async findOne(id: string, scope: CompanyListScope = {}, employeeId?: string) {
    const where: any = { id, ...buildCompanyScopeWhere(scope) };
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder)
      throw new NotFoundException(`Work order with ID ${id} not found`);
    return workOrder;
  }

  async update(
    id: string,
    updateWorkOrderDto: UpdateWorkOrderDto,
    scope: CompanyListScope = {},
    employeeId?: string,
  ) {
    const where: any = { id, ...buildCompanyScopeWhere(scope) };
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder)
      throw new NotFoundException(`Work order with ID ${id} not found`);

    const previousStatus = workOrder.status;

    // Validate category if provided
    if (
      updateWorkOrderDto.categoryId !== undefined &&
      updateWorkOrderDto.categoryId
    ) {
      const sid = scope.shelterId || workOrder.shelterId;
      try {
        await this.workOrderCategoryService.findOne(
          updateWorkOrderDto.categoryId,
          sid,
        );
      } catch (error) {
        if (error instanceof NotFoundException)
          throw new BadRequestException(
            `Category not found or does not belong to this shelter`,
          );
        throw error;
      }
    }

    // Handle date conversions
    if (updateWorkOrderDto.requestDate !== undefined) {
      (updateWorkOrderDto as any).requestDate = new Date(
        updateWorkOrderDto.requestDate,
      );
    }
    if (updateWorkOrderDto.completedDate !== undefined) {
      let dateStr = updateWorkOrderDto.completedDate.trim();
      if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) {
        const [m, d, y] = dateStr.split("-");
        dateStr = `${y}-${m}-${d}`;
      }
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateStr)) dateStr += ":00";
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(dateStr)) dateStr += "Z";
      const d = new Date(dateStr);
      if (isNaN(d.getTime()))
        throw new BadRequestException(`Invalid completedDate format`);
      (updateWorkOrderDto as any).completedDate = d;
    }
    if (updateWorkOrderDto.completedWorkInspectedDate !== undefined) {
      if (
        !updateWorkOrderDto.completedWorkInspectedDate ||
        updateWorkOrderDto.completedWorkInspectedDate === ""
      ) {
        (updateWorkOrderDto as any).completedWorkInspectedDate = null;
      } else {
        const d = new Date(updateWorkOrderDto.completedWorkInspectedDate);
        if (isNaN(d.getTime()))
          throw new BadRequestException(
            `Invalid completedWorkInspectedDate format`,
          );
        (updateWorkOrderDto as any).completedWorkInspectedDate = d;
      }
    }

    // Apply updates
    const { emails, ...updateFields } = updateWorkOrderDto as any;
    Object.assign(workOrder, updateFields);
    const updated = await this.workOrderRepo.save(workOrder);
    this.logger.log(`Work order updated: ${id}`);

    if (
      updateWorkOrderDto.status &&
      updateWorkOrderDto.status !== previousStatus
    ) {
      try {
        const history = this.historyRepo.create({
          workOrderId: id,
          shelterId: updated.shelterId,
          fromStatus: previousStatus,
          toStatus: updateWorkOrderDto.status,
          changedAt: new Date(),
        });
        await this.historyRepo.save(history);
      } catch (err: any) {
        this.logger.error(
          `Failed to record work order history: ${err.message}`,
        );
      }

      // Send status change email to work order creator (via createdBy employee lookup)
      if (updated.createdBy) {
        const creator = await this.employeeRepo.findOne({
          where: { id: updated.createdBy },
        });
        if (creator?.email) {
          const shelter = await this.shelterRepo.findOne({
            where: { id: updated.shelterId },
          });
          let categoryName: string | undefined;
          if (updated.categoryId) {
            try {
              const cat = await this.workOrderCategoryService.findOne(
                updated.categoryId,
                updated.shelterId,
              );
              categoryName = cat.name || undefined;
            } catch {}
          }
          const woData = {
            title: updated.title,
            category: categoryName,
            facility: shelter?.name,
            floor: updated.floor,
            roomNo: updated.roomNo,
            bedNo: updated.bedNo,
            status: updated.status,
            priority: updated.priorityLevel,
            description: updated.description,
            mode: "updated" as const,
          };
          this.emailService
            .sendWorkOrderUpdatedEmail(
              creator.email,
              woData,
              shelter?.fromEmail || undefined,
              shelter?.fromName || undefined,
            )
            .catch((err) =>
              this.logger.error(
                `Failed to send status change email to creator: ${err.message}`,
              ),
            );
        }
      }
    }

    const sid = updated.shelterId;
    this.sendWorkOrderEmails(id, sid, emails).catch((err) =>
      this.logger.error(`Error sending work order emails: ${err.message}`),
    );
    return updated;
  }

  async getHistory(
    workOrderId: string,
    scope: CompanyListScope = {},
    employeeId?: string,
  ) {
    const woWhere: any = { id: workOrderId, ...buildCompanyScopeWhere(scope) };
    const workOrder = await this.workOrderRepo.findOne({ where: woWhere });
    if (!workOrder)
      throw new NotFoundException(
        `Work order with ID ${workOrderId} not found`,
      );
    return this.historyRepo.find({
      where: { workOrderId },
      order: { changedAt: "ASC", createdAt: "ASC" },
    });
  }

  async getAllHistory(shelterId?: string, page = 1, limit = 10) {
    const where: any = shelterId ? { shelterId } : {};
    const [data, total] = await this.historyRepo.findAndCount({
      where,
      order: { changedAt: "DESC" },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { total, page, limit, totalPages: Math.ceil(total / limit), data };
  }

  async findAllWithHistory(
    scope: CompanyListScope = {},
    page = 1,
    limit = 10,
    employeeId?: string,
  ) {
    const qb = this.workOrderRepo
      .createQueryBuilder("wo")
      .orderBy("wo.createdAt", "DESC");
    applyShelterLinkedCompanyScopeToQueryBuilder(qb, "wo", scope);
    if (employeeId) qb.andWhere("wo.createdBy = :employeeId", { employeeId });
    const [workOrders, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const data = await Promise.all(
      workOrders.map(async (wo) => {
        const history = await this.historyRepo.find({
          where: { workOrderId: wo.id },
          order: { changedAt: "ASC" },
        });
        return { ...wo, history };
      }),
    );
    return { total, page, limit, totalPages: Math.ceil(total / limit), data };
  }

  async remove(id: string, scope: CompanyListScope = {}, employeeId?: string) {
    const where: any = { id, ...buildCompanyScopeWhere(scope) };
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder)
      throw new NotFoundException(`Work order with ID ${id} not found`);
    await this.workOrderRepo.remove(workOrder);
    this.logger.log(`Work order deleted: ${id}`);
    return { message: "Work order deleted successfully", id };
  }

  async sendWorkOrderEmail(sendWorkOrderEmailDto: SendWorkOrderEmailDto) {
    const { workOrderId, emails } = sendWorkOrderEmailDto;
    const workOrder = await this.workOrderRepo.findOne({
      where: { id: workOrderId },
    });
    if (!workOrder)
      throw new NotFoundException(
        `Work order with ID ${workOrderId} not found`,
      );
    const shelter = await this.shelterRepo.findOne({
      where: { id: workOrder.shelterId },
    });

    let categoryName: string | null = null;
    if (workOrder.categoryId) {
      try {
        const cat = await this.workOrderCategoryService.findOne(
          workOrder.categoryId,
          workOrder.shelterId,
        );
        categoryName = cat.name || null;
      } catch {}
    }

    const woData = {
      title: workOrder.title,
      category: categoryName || undefined,
      shelter: shelter?.name,
      floor: workOrder.floor,
      roomNo: workOrder.roomNo,
      bedNo: workOrder.bedNo,
      status: (workOrder as any).status,
      priority: (workOrder as any).priority,
      description: (workOrder as any).description,
      mode: "details" as const,
    };

    emails.forEach((toEmail) => {
      this.emailService
        .sendWorkOrderDetailsEmail(
          toEmail,
          woData,
          shelter?.fromEmail || undefined,
          shelter?.fromName || undefined,
        )
        .then((r) => {
          if (!r.success)
            this.logger.error(`Failed to send email to ${toEmail}: ${r.error}`);
        })
        .catch((err) =>
          this.logger.error(
            `Error sending email to ${toEmail}: ${err.message}`,
          ),
        );
    });

    this.logger.log(
      `Queued ${emails.length} work order email(s) for work order ${workOrderId}`,
    );
    return {
      success: true,
      message: "Emails queued for sending",
      workOrderId,
      count: emails.length,
      emails,
    };
  }

  private applyWorkOrderSearch(
    qb: SelectQueryBuilder<WorkOrder>,
    search: string,
  ) {
    const trimmed = search.trim();
    if (!trimmed) return;

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    const compact = trimmed.replace(/\s+/g, "");
    const params: Record<string, string> = {
      s: `%${trimmed}%`,
      compact: `%${compact}%`,
    };

    const conditions = [
      "wo.workOrderNumber ILIKE :s",
      "wo.title ILIKE :s",
      "wo.firstName ILIKE :s",
      "wo.lastName ILIKE :s",
      "wo.roomNo ILIKE :s",
      "wo.bedNo ILIKE :s",
      "wo.description ILIKE :s",
      "TRIM(CONCAT(COALESCE(wo.firstName, ''), ' ', COALESCE(wo.lastName, ''))) ILIKE :s",
      "REPLACE(CONCAT(COALESCE(wo.firstName, ''), COALESCE(wo.lastName, '')), ' ', '') ILIKE :compact",
    ];

    if (tokens.length >= 2) {
      const tokenClause = tokens
        .map((token, i) => {
          params[`tok${i}`] = `%${token}%`;
          return `(wo.firstName ILIKE :tok${i} OR wo.lastName ILIKE :tok${i})`;
        })
        .join(" AND ");
      conditions.push(`(${tokenClause})`);
    }

    qb.andWhere(`(${conditions.join(" OR ")})`, params);
  }
}
