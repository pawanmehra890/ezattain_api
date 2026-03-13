import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { WorkOrder } from './entities/work-order.entity';
import { WorkOrderHistory } from './entities/work-order-history.entity';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { SendWorkOrderEmailDto } from './dto/send-work-order-email.dto';
import { Shelter } from '../shelters/entities/shelter.entity';
import { EmailService } from '../email/email.service';
import { WorkOrderEmailService } from './work-order-email-template.service';
import { WorkOrderCategoryService } from './work-order-category.service';

@Injectable()
export class WorkOrdersService {
  private readonly logger = new Logger(WorkOrdersService.name);

  constructor(
    @InjectRepository(WorkOrder) private workOrderRepo: Repository<WorkOrder>,
    @InjectRepository(WorkOrderHistory) private historyRepo: Repository<WorkOrderHistory>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    private readonly emailService: EmailService,
    private readonly workOrderEmailService: WorkOrderEmailService,
    private readonly workOrderCategoryService: WorkOrderCategoryService,
  ) { }

  private formatDateTime(date: Date | undefined): string {
    if (!date) return 'N/A';
    const d = new Date(date);
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${month}-${day}-${year} ${hours}:${minutes}`;
  }

  private buildWorkOrderEmailHtml(workOrderData: any, shelter: any, categoryName: string | null, location: string): string {
    const priorityDisplay = workOrderData.priorityLevel
      ? workOrderData.priorityLevel.charAt(0).toUpperCase() + workOrderData.priorityLevel.slice(1)
      : 'N/A';
    const statusDisplay = workOrderData.status
      ? workOrderData.status.charAt(0).toUpperCase() + workOrderData.status.slice(1).replace('_', ' ')
      : 'N/A';
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Work Order</title></head>
<body style="font-family:'Segoe UI',sans-serif;line-height:1.6;color:#333;max-width:700px;margin:0 auto;padding:20px;background:#f5f5f5;">
  <div style="background:linear-gradient(135deg,#667eea 0%,#764ba2 100%);padding:30px;border-radius:10px 10px 0 0;text-align:center;">
    <h1 style="color:#fff;margin:0;font-size:28px;">Ezattain</h1>
    <p style="color:#fff;margin:10px 0 0 0;font-size:16px;">Work Order Updated</p>
  </div>
  <div style="background:#fff;padding:40px;border-radius:0 0 10px 10px;box-shadow:0 2px 10px rgba(0,0,0,0.1);">
    <h2 style="color:#667eea;margin-top:0;border-bottom:2px solid #667eea;padding-bottom:10px;">${workOrderData.title || 'N/A'}</h2>
    <div style="background:#f8f9fa;padding:25px;border-radius:8px;margin:30px 0;border-left:4px solid #667eea;">
      <h3 style="color:#667eea;margin-top:0;">Work Order Information</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:10px 0;font-weight:bold;width:180px;">Work Order #:</td><td style="padding:10px 0;color:#555;">${workOrderData.workOrderNumber || workOrderData.id || 'N/A'}</td></tr>
        <tr><td style="padding:10px 0;font-weight:bold;">Title:</td><td style="padding:10px 0;color:#555;">${workOrderData.title || 'N/A'}</td></tr>
        ${categoryName ? `<tr><td style="padding:10px 0;font-weight:bold;">Category:</td><td style="padding:10px 0;color:#555;">${categoryName}</td></tr>` : ''}
        <tr><td style="padding:10px 0;font-weight:bold;">Requester:</td><td style="padding:10px 0;color:#555;">${[workOrderData.firstName, workOrderData.lastName].filter(Boolean).join(' ') || 'N/A'}</td></tr>
        <tr><td style="padding:10px 0;font-weight:bold;">Status:</td><td style="padding:10px 0;color:#555;"><span style="background:${workOrderData.status === 'completed' ? '#28a745' : workOrderData.status === 'in_progress' ? '#ffc107' : workOrderData.status === 'cancelled' ? '#dc3545' : '#6c757d'};color:white;padding:4px 12px;border-radius:4px;font-size:12px;">${statusDisplay}</span></td></tr>
        <tr><td style="padding:10px 0;font-weight:bold;">Priority:</td><td style="padding:10px 0;color:#555;"><span style="background:${workOrderData.priorityLevel === 'urgent' ? '#dc3545' : workOrderData.priorityLevel === 'high' ? '#fd7e14' : workOrderData.priorityLevel === 'medium' ? '#ffc107' : '#28a745'};color:white;padding:4px 12px;border-radius:4px;font-size:12px;">${priorityDisplay}</span></td></tr>
        <tr><td style="padding:10px 0;font-weight:bold;">Request Date:</td><td style="padding:10px 0;color:#555;">${this.formatDateTime(workOrderData.requestDate)}</td></tr>
        ${workOrderData.completedDate ? `<tr><td style="padding:10px 0;font-weight:bold;">Completed Date:</td><td style="padding:10px 0;color:#555;">${this.formatDateTime(workOrderData.completedDate)}</td></tr>` : ''}
        ${workOrderData.workCompletedBy ? `<tr><td style="padding:10px 0;font-weight:bold;">Completed By:</td><td style="padding:10px 0;color:#555;">${workOrderData.workCompletedBy}</td></tr>` : ''}
      </table>
    </div>
    <div style="background:#e7f3ff;padding:25px;border-radius:8px;margin:30px 0;border-left:4px solid #2196F3;">
      <h3 style="color:#2196F3;margin-top:0;">Location Details</h3>
      <table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:10px 0;font-weight:bold;width:180px;">Shelter:</td><td style="padding:10px 0;color:#555;">${shelter?.name || 'N/A'}</td></tr>
        ${shelter?.address ? `<tr><td style="padding:10px 0;font-weight:bold;">Address:</td><td style="padding:10px 0;color:#555;">${shelter.address}${shelter.city ? `, ${shelter.city}` : ''}${shelter.state ? `, ${shelter.state}` : ''}${shelter.zipCode ? ` ${shelter.zipCode}` : ''}</td></tr>` : ''}
        <tr><td style="padding:10px 0;font-weight:bold;">Location:</td><td style="padding:10px 0;color:#555;">${location}</td></tr>
      </table>
    </div>
    ${workOrderData.description ? `<div style="background:#fff3cd;padding:25px;border-radius:8px;margin:30px 0;border-left:4px solid #ffc107;"><h3 style="color:#856404;margin-top:0;">Description</h3><p style="color:#856404;margin:0;white-space:pre-wrap;">${workOrderData.description}</p></div>` : ''}
    <hr style="border:none;border-top:1px solid #e0e0e0;margin:30px 0;">
    <p style="color:#999;font-size:12px;text-align:center;margin:0;">This is an automated message from Ezattain. Please do not reply to this email.</p>
  </div>
</body></html>`;
  }

  private async sendWorkOrderEmails(workOrderId: string, shelterId: string, specifiedEmails?: string[]) {
    const result = { success: true, totalEmails: 0, sent: 0, failed: 0, results: [] as any[] };
    try {
      const workOrder = await this.workOrderRepo.findOne({ where: { id: workOrderId } });
      if (!workOrder) return result;

      const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });

      let categoryName: string | null = null;
      if (workOrder.categoryId) {
        try {
          const cat = await this.workOrderCategoryService.findOne(workOrder.categoryId, shelterId);
          categoryName = (cat as any).name || null;
        } catch { }
      }

      let activeEmails: string[] = specifiedEmails?.length
        ? specifiedEmails
        : await this.workOrderEmailService.findActiveEmailsByCategory(shelterId, workOrder.categoryId || undefined);

      if (!activeEmails.length) return result;
      result.totalEmails = activeEmails.length;

      const locationParts: string[] = [];
      if (workOrder.floor) locationParts.push(`Floor ${workOrder.floor}`);
      if (workOrder.roomNo) locationParts.push(`Room ${workOrder.roomNo}`);
      if (workOrder.bedNo) locationParts.push(`Bed ${workOrder.bedNo}`);
      const location = locationParts.join(', ') || 'N/A';

      const html = this.buildWorkOrderEmailHtml(workOrder, shelter, categoryName, location);
      const emailPromises = activeEmails.map(async (email) => {
        try {
          const r = await this.emailService.sendEmail({
            to: email,
            subject: `Work Order Updated - ${workOrder.title}${categoryName ? ` [${categoryName}]` : ''}`,
            fromEmail: shelter?.fromEmail || undefined,
            fromName: shelter?.fromName || undefined,
            html,
            text: `Work Order Updated - ${workOrder.title}\n\nShelter: ${shelter?.name || 'N/A'}\nLocation: ${location}`,
          });
          if (r.success) { result.sent++; result.results.push({ email, success: true }); }
          else { result.failed++; result.results.push({ email, success: false, error: r.error }); }
        } catch (err: any) {
          result.failed++; result.results.push({ email, success: false, error: err.message });
        }
      });
      await Promise.all(emailPromises);
      result.success = result.failed === 0;
    } catch (error: any) {
      this.logger.error(`Error sending emails for work order ${workOrderId}: ${error.message}`);
      result.success = false;
    }
    return result;
  }

  async create(createWorkOrderDto: CreateWorkOrderDto, shelterId: string, employeeId?: string) {
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new NotFoundException(`Shelter with ID ${shelterId} not found`);
    if (!shelter.isActive || shelter.isDeleted) throw new BadRequestException('Shelter is inactive or deleted');

    // Generate work order number
    const shelterCode = (shelter.code || 'WO').replace(/[^a-zA-Z0-9]/g, '') || 'WO';
    const prefix = `WO${shelterCode}-`;
    const latest = await this.workOrderRepo
      .createQueryBuilder('wo')
      .where('wo.shelterId = :shelterId', { shelterId })
      .andWhere('wo.workOrderNumber LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('wo.workOrderNumber', 'DESC')
      .select(['wo.workOrderNumber'])
      .getOne();
    let nextSeq = 1;
    if (latest?.workOrderNumber) {
      const match = latest.workOrderNumber.match(/-(\d+)$/);
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }
    const workOrderNumber = `${prefix}${String(nextSeq).padStart(6, '0')}`;

    if (createWorkOrderDto.categoryId) {
      try { await this.workOrderCategoryService.findOne(createWorkOrderDto.categoryId, shelterId); }
      catch (error) {
        if (error instanceof NotFoundException) throw new BadRequestException(`Category with ID ${createWorkOrderDto.categoryId} not found or does not belong to this shelter`);
        throw error;
      }
    }

    const workOrder = this.workOrderRepo.create({
      ...createWorkOrderDto,
      workOrderNumber,
      requestDate: new Date(createWorkOrderDto.requestDate),
      shelterId,
      status: 'pending',
      createdBy: employeeId || undefined,
    });
    const saved = await this.workOrderRepo.save(workOrder);
    this.logger.log(`Work order created: ${saved.id} for shelter ${shelterId}`);

    this.sendWorkOrderEmails(saved.id, shelterId, createWorkOrderDto.emails)
      .catch(err => this.logger.error(`Error sending work order emails: ${err.message}`));

    return saved;
  }

  async findAll(shelterId?: string, page = 1, limit = 10, startDate?: string, endDate?: string, employeeId?: string, status?: string, priority?: string, search?: string) {
    const qb = this.workOrderRepo.createQueryBuilder('wo').orderBy('wo.createdAt', 'DESC');
    if (shelterId) qb.andWhere('wo.shelterId = :shelterId', { shelterId });
    if (employeeId) qb.andWhere('wo.createdBy = :employeeId', { employeeId });
    if (startDate) { const s = new Date(startDate); s.setHours(0, 0, 0, 0); qb.andWhere('wo.requestDate >= :s', { s }); }
    if (endDate) { const e = new Date(endDate); e.setHours(23, 59, 59, 999); qb.andWhere('wo.requestDate <= :e', { e }); }
    if (status) qb.andWhere('wo.status = :status', { status });
    if (priority) qb.andWhere('wo.priorityLevel = :priority', { priority });
    if (search) {
      qb.andWhere('(wo.workOrderNumber ILIKE :s OR wo.title ILIKE :s OR wo.firstName ILIKE :s OR wo.lastName ILIKE :s OR wo.roomNo ILIKE :s OR wo.bedNo ILIKE :s)', { s: `%${search}%` });
    }
    const [data, total] = await qb.skip((page - 1) * limit).take(limit).getManyAndCount();
    return { total, page, limit, totalPages: Math.ceil(total / limit), data };
  }

  async findOne(id: string, shelterId?: string, employeeId?: string) {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder) throw new NotFoundException(`Work order with ID ${id} not found`);
    return workOrder;
  }

  async update(id: string, updateWorkOrderDto: UpdateWorkOrderDto, shelterId?: string, employeeId?: string) {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder) throw new NotFoundException(`Work order with ID ${id} not found`);

    const previousStatus = workOrder.status;

    // Validate category if provided
    if (updateWorkOrderDto.categoryId !== undefined && updateWorkOrderDto.categoryId) {
      const sid = shelterId || workOrder.shelterId;
      try { await this.workOrderCategoryService.findOne(updateWorkOrderDto.categoryId, sid); }
      catch (error) {
        if (error instanceof NotFoundException) throw new BadRequestException(`Category not found or does not belong to this shelter`);
        throw error;
      }
    }

    // Handle date conversions
    if (updateWorkOrderDto.requestDate !== undefined) {
      (updateWorkOrderDto as any).requestDate = new Date(updateWorkOrderDto.requestDate);
    }
    if (updateWorkOrderDto.completedDate !== undefined) {
      let dateStr = updateWorkOrderDto.completedDate.trim();
      if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) { const [m, d, y] = dateStr.split('-'); dateStr = `${y}-${m}-${d}`; }
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateStr)) dateStr += ':00';
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(dateStr)) dateStr += 'Z';
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) throw new BadRequestException(`Invalid completedDate format`);
      (updateWorkOrderDto as any).completedDate = d;
    }
    if (updateWorkOrderDto.completedWorkInspectedDate !== undefined) {
      if (!updateWorkOrderDto.completedWorkInspectedDate || updateWorkOrderDto.completedWorkInspectedDate === '') {
        (updateWorkOrderDto as any).completedWorkInspectedDate = null;
      } else {
        const d = new Date(updateWorkOrderDto.completedWorkInspectedDate);
        if (isNaN(d.getTime())) throw new BadRequestException(`Invalid completedWorkInspectedDate format`);
        (updateWorkOrderDto as any).completedWorkInspectedDate = d;
      }
    }

    // Apply updates
    const { emails, ...updateFields } = updateWorkOrderDto as any;
    Object.assign(workOrder, updateFields);
    const updated = await this.workOrderRepo.save(workOrder);
    this.logger.log(`Work order updated: ${id}`);

    if (updateWorkOrderDto.status && updateWorkOrderDto.status !== previousStatus) {
      try {
        const history = this.historyRepo.create({ workOrderId: id, shelterId: updated.shelterId, fromStatus: previousStatus, toStatus: updateWorkOrderDto.status, changedAt: new Date() });
        await this.historyRepo.save(history);
      } catch (err: any) {
        this.logger.error(`Failed to record work order history: ${err.message}`);
      }
    }

    const sid = updated.shelterId;
    this.sendWorkOrderEmails(id, sid, emails).catch(err => this.logger.error(`Error sending work order emails: ${err.message}`));
    return updated;
  }

  async getHistory(workOrderId: string, shelterId?: string, employeeId?: string) {
    if (employeeId) {
      const wo = await this.workOrderRepo.findOne({ where: { id: workOrderId, createdBy: employeeId, ...(shelterId ? { shelterId } : {}) } });
      if (!wo) throw new NotFoundException(`Work order with ID ${workOrderId} not found`);
    }
    const where: any = { workOrderId };
    if (shelterId) where.shelterId = shelterId;
    return this.historyRepo.find({ where, order: { changedAt: 'ASC', createdAt: 'ASC' } });
  }

  async getAllHistory(shelterId?: string, page = 1, limit = 10) {
    const where: any = shelterId ? { shelterId } : {};
    const [data, total] = await this.historyRepo.findAndCount({ where, order: { changedAt: 'DESC' }, skip: (page - 1) * limit, take: limit });
    return { total, page, limit, totalPages: Math.ceil(total / limit), data };
  }

  async findAllWithHistory(shelterId?: string, page = 1, limit = 10, employeeId?: string) {
    const where: any = {};
    if (shelterId) where.shelterId = shelterId;
    if (employeeId) where.createdBy = employeeId;
    const [workOrders, total] = await this.workOrderRepo.findAndCount({ where, order: { createdAt: 'DESC' }, skip: (page - 1) * limit, take: limit });
    const data = await Promise.all(workOrders.map(async (wo) => {
      const history = await this.historyRepo.find({ where: { workOrderId: wo.id }, order: { changedAt: 'ASC' } });
      return { ...wo, history };
    }));
    return { total, page, limit, totalPages: Math.ceil(total / limit), data };
  }

  async remove(id: string, shelterId?: string, employeeId?: string) {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    if (employeeId) where.createdBy = employeeId;
    const workOrder = await this.workOrderRepo.findOne({ where });
    if (!workOrder) throw new NotFoundException(`Work order with ID ${id} not found`);
    await this.workOrderRepo.remove(workOrder);
    this.logger.log(`Work order deleted: ${id}`);
    return { message: 'Work order deleted successfully', id };
  }

  async sendWorkOrderEmail(sendWorkOrderEmailDto: SendWorkOrderEmailDto) {
    const { workOrderId, emails } = sendWorkOrderEmailDto;
    const workOrder = await this.workOrderRepo.findOne({ where: { id: workOrderId } });
    if (!workOrder) throw new NotFoundException(`Work order with ID ${workOrderId} not found`);
    const shelter = await this.shelterRepo.findOne({ where: { id: workOrder.shelterId } });

    const locationParts: string[] = [];
    if (workOrder.floor) locationParts.push(`Floor ${workOrder.floor}`);
    if (workOrder.roomNo) locationParts.push(`Room ${workOrder.roomNo}`);
    if (workOrder.bedNo) locationParts.push(`Bed ${workOrder.bedNo}`);
    const location = locationParts.join(', ') || 'N/A';

    let categoryName: string | null = null;
    if (workOrder.categoryId) {
      try { const cat = await this.workOrderCategoryService.findOne(workOrder.categoryId, workOrder.shelterId); categoryName = (cat as any).name || null; } catch { }
    }

    const html = this.buildWorkOrderEmailHtml(workOrder, shelter, categoryName, location);
    const subject = `Work Order Details - ${workOrder.title}${categoryName ? ` [${categoryName}]` : ''}`;

    emails.forEach((toEmail) => {
      this.emailService.sendEmail({ to: toEmail, subject, html, text: `Work Order Details - ${workOrder.title}` })
        .then(r => { if (!r.success) this.logger.error(`Failed to send email to ${toEmail}: ${r.error}`); })
        .catch(err => this.logger.error(`Error sending email to ${toEmail}: ${err.message}`));
    });

    this.logger.log(`Queued ${emails.length} work order email(s) for work order ${workOrderId}`);
    return { success: true, message: 'Emails queued for sending', workOrderId, count: emails.length, emails };
  }
}
