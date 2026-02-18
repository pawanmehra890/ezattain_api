import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { WorkOrder, WorkOrderDocument } from './entities/work-order.entity';
import { WorkOrderHistory, WorkOrderHistoryDocument } from './entities/work-order-history.entity';
import { CreateWorkOrderDto } from './dto/create-work-order.dto';
import { UpdateWorkOrderDto } from './dto/update-work-order.dto';
import { SendWorkOrderEmailDto } from './dto/send-work-order-email.dto';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { EmailService } from '../email/email.service';
import { WorkOrderEmailService } from './work-order-email-template.service';
import { WorkOrderCategoryService } from './work-order-category.service';

@Injectable()
export class WorkOrdersService {
  private readonly logger = new Logger(WorkOrdersService.name);

  constructor(
    @InjectModel(WorkOrder.name) private workOrderModel: Model<WorkOrderDocument>,
    @InjectModel(WorkOrderHistory.name) private workOrderHistoryModel: Model<WorkOrderHistoryDocument>,
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
    private readonly emailService: EmailService,
    private readonly workOrderEmailService: WorkOrderEmailService,
    private readonly workOrderCategoryService: WorkOrderCategoryService,
  ) { }


  /**
   * Helper method to send work order email to active email addresses
   * @param workOrderId - The work order ID
   * @param facilityId - The facility ID
   * @param specifiedEmails - Optional array of specific email addresses to send to (from frontend selection)
   * @returns Object with email sending results
   */
  private async sendWorkOrderEmails(workOrderId: string, facilityId: string, specifiedEmails?: string[]): Promise<{
    success: boolean;
    totalEmails: number;
    sent: number;
    failed: number;
    results: Array<{ email: string; success: boolean; error?: string }>;
  }> {
    const result = {
      success: true,
      totalEmails: 0,
      sent: 0,
      failed: 0,
      results: [] as Array<{ email: string; success: boolean; error?: string }>,
    };

    try {
      // Get work order with populated facility and category for email
      const workOrderWithFacility = await this.workOrderModel
        .findById(workOrderId)
        .populate('facilityId', 'name code address city state zipCode fromEmail fromName')
        .populate('categoryId', 'name')
        .exec();

      if (!workOrderWithFacility) {
        this.logger.warn(`Work order ${workOrderId} not found for email sending`);
        return result;
      }

      const workOrderData = workOrderWithFacility.toObject();
      const categoryData = workOrderData.categoryId as any;
      // Extract categoryId - could be ObjectId or populated object
      const categoryId = categoryData
        ? (categoryData._id ? categoryData._id.toString() : (categoryData.toString ? categoryData.toString() : categoryData))
        : undefined;

      // Use specified emails if provided, otherwise get active emails filtered by categoryId
      let activeEmails: string[] = [];

      if (specifiedEmails && specifiedEmails.length > 0) {
        // Use the emails specified from frontend
        activeEmails = specifiedEmails;
        this.logger.log(`Using ${activeEmails.length} specified email(s) from frontend selection`);
      } else {
        // Get active emails filtered by categoryId (if work order has a category)
        activeEmails = await this.workOrderEmailService.findActiveEmailsByCategory(facilityId, categoryId);
        this.logger.log(`Found ${activeEmails.length} active email(s) for category ${categoryId || 'none'}`);
      }

      if (activeEmails && activeEmails.length > 0) {
        this.logger.log(`Sending work order details to ${activeEmails.length} email(s)`);

        const categoryData = workOrderData.categoryId as any;
        const categoryName = categoryData?.name || null;

        // Format dates
        const formatDateTime = (date: Date | undefined): string => {
          if (!date) return 'N/A';
          const d = new Date(date);
          const month = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          const year = d.getFullYear();
          const hours = String(d.getHours()).padStart(2, '0');
          const minutes = String(d.getMinutes()).padStart(2, '0');
          return `${month}-${day}-${year} ${hours}:${minutes}`;
        };

        // Build location string
        const locationParts: string[] = [];
        if (workOrderData.floor) locationParts.push(`Floor ${workOrderData.floor}`);
        if (workOrderData.roomNo) locationParts.push(`Room ${workOrderData.roomNo}`);
        if (workOrderData.bedNo) locationParts.push(`Bed ${workOrderData.bedNo}`);
        const location = locationParts.length > 0 ? locationParts.join(', ') : 'N/A';

        // Priority level display
        const priorityDisplay = workOrderData.priorityLevel
          ? workOrderData.priorityLevel.charAt(0).toUpperCase() + workOrderData.priorityLevel.slice(1)
          : 'N/A';

        // Status display
        const statusDisplay = workOrderData.status
          ? workOrderData.status.charAt(0).toUpperCase() + workOrderData.status.slice(1).replace('_', ' ')
          : 'N/A';

        // Generate filename with category
        const sanitizeForFilename = (str: string): string => {
          return str.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        };
        const categoryPart = categoryName ? `_${sanitizeForFilename(categoryName)}` : '';
        const titlePart = sanitizeForFilename(workOrderData.title || 'work_order');
        const dateStr = formatDateTime(workOrderData.requestDate).replace(/[^a-z0-9]/gi, '_');
        const filename = `WorkOrder${categoryPart}_${titlePart}_${dateStr}`;

        result.totalEmails = activeEmails.length;

        // Get facility's custom email settings if available
        const facilityData = workOrderData.facilityId as any;
        const customFromEmail = facilityData?.fromEmail || undefined;
        const customFromName = facilityData?.fromName || undefined;

        // Send email to all active email addresses and wait for all to complete
        const emailPromises = activeEmails.map(async (email) => {
          try {
            const emailResult = await this.emailService.sendEmail({
              to: email,
              subject: `Work Order Updated - ${workOrderData.title}${categoryName ? ` [${categoryName}]` : ''}`,
              fromEmail: customFromEmail,
              fromName: customFromName,
              html: `
                <!DOCTYPE html>
                <html>
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1.0">
                  <title>Work Order Updated</title>
                </head>
                <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
                  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
                    <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
                    <p style="color: #ffffff; margin: 10px 0 0 0; font-size: 16px;">Work Order Updated</p>
                  </div>
                  <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                    <h2 style="color: #667eea; margin-top: 0; font-size: 24px; border-bottom: 2px solid #667eea; padding-bottom: 10px;">${workOrderData.title || 'N/A'}</h2>
                    
                    <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
                      <h3 style="color: #667eea; margin-top: 0; font-size: 18px;">Work Order Information</h3>
                      <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Title:</td>
                          <td style="padding: 10px 0; color: #555;">${workOrderData.title || 'N/A'}</td>
                        </tr>
                        ${categoryName ? `
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Category:</td>
                          <td style="padding: 10px 0; color: #555;">${categoryName}</td>
                        </tr>
                        ` : ''}
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Requester Name:</td>
                          <td style="padding: 10px 0; color: #555;">${[workOrderData.firstName, workOrderData.lastName].filter(Boolean).join(' ').trim() || 'N/A'}</td>
                        </tr>
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Status:</td>
                          <td style="padding: 10px 0; color: #555;">
                            <span style="background-color: ${workOrderData.status === 'completed' ? '#28a745' : workOrderData.status === 'in_progress' ? '#ffc107' : workOrderData.status === 'cancelled' ? '#dc3545' : '#6c757d'}; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: bold;">
                              ${statusDisplay}
                            </span>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Priority Level:</td>
                          <td style="padding: 10px 0; color: #555;">
                            <span style="background-color: ${workOrderData.priorityLevel === 'urgent' ? '#dc3545' : workOrderData.priorityLevel === 'high' ? '#fd7e14' : workOrderData.priorityLevel === 'medium' ? '#ffc107' : '#28a745'}; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: bold;">
                              ${priorityDisplay}
                            </span>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Request Date:</td>
                          <td style="padding: 10px 0; color: #555;">${formatDateTime(workOrderData.requestDate)}</td>
                        </tr>
                        ${workOrderData.completedDate ? `
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Completed Date:</td>
                          <td style="padding: 10px 0; color: #555;">${formatDateTime(workOrderData.completedDate)}</td>
                        </tr>
                        ` : ''}
                        ${workOrderData.workCompletedBy ? `
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Completed By:</td>
                          <td style="padding: 10px 0; color: #555;">${workOrderData.workCompletedBy}</td>
                        </tr>
                        ` : ''}
                      </table>
                    </div>

                    <div style="background-color: #e7f3ff; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #2196F3;">
                      <h3 style="color: #2196F3; margin-top: 0; font-size: 18px;">Location Details</h3>
                      <table style="width: 100%; border-collapse: collapse;">
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Facility:</td>
                          <td style="padding: 10px 0; color: #555;">${facilityData?.name || 'N/A'}</td>
                        </tr>
                        ${facilityData?.address ? `
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Address:</td>
                          <td style="padding: 10px 0; color: #555;">${facilityData.address}${facilityData.city ? `, ${facilityData.city}` : ''}${facilityData.state ? `, ${facilityData.state}` : ''}${facilityData.zipCode ? ` ${facilityData.zipCode}` : ''}</td>
                        </tr>
                        ` : ''}
                        <tr>
                          <td style="padding: 10px 0; font-weight: bold; color: #333;">Location:</td>
                          <td style="padding: 10px 0; color: #555;">${location}</td>
                        </tr>
                      </table>
                    </div>

                    ${workOrderData.description ? `
                    <div style="background-color: #fff3cd; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #ffc107;">
                      <h3 style="color: #856404; margin-top: 0; font-size: 18px;">Description</h3>
                      <p style="color: #856404; margin: 0; white-space: pre-wrap;">${workOrderData.description}</p>
                    </div>
                    ` : ''}

                    <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                    
                    <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                      This is an automated message from Ezattain. Please do not reply to this email.<br>
                      For any questions or concerns, please contact your administrator.
                    </p>
                  </div>
                </body>
                </html>
              `,
              text: `
                Work Order Updated - ${workOrderData.title || 'N/A'}

                Work Order Information:
                ${workOrderData.workOrderNumber ? `Work Order Number: ${workOrderData.workOrderNumber}\n` : ''}Title: ${workOrderData.title || 'N/A'}
                ${categoryName ? `Category: ${categoryName}\n` : ''}Requester Name: ${[workOrderData.firstName, workOrderData.lastName].filter(Boolean).join(' ').trim() || 'N/A'}
                Status: ${statusDisplay}
                Priority Level: ${priorityDisplay}
                Request Date: ${formatDateTime(workOrderData.requestDate)}
                ${workOrderData.completedDate ? `Completed Date: ${formatDateTime(workOrderData.completedDate)}\n` : ''}${workOrderData.workCompletedBy ? `Completed By: ${workOrderData.workCompletedBy}\n` : ''}
                Location Details:
                Facility: ${facilityData?.name || 'N/A'}
                ${facilityData?.address ? `Address: ${facilityData.address}${facilityData.city ? `, ${facilityData.city}` : ''}${facilityData.state ? `, ${facilityData.state}` : ''}${facilityData.zipCode ? ` ${facilityData.zipCode}` : ''}\n` : ''}Location: ${location}
                ${workOrderData.description ? `Description:\n${workOrderData.description}\n\n` : ''}
                This is an automated message from Ezattain. Please do not reply to this email.
                For any questions or concerns, please contact your administrator.
              `,
            });

            if (emailResult.success) {
              this.logger.log(`Email sent successfully to ${email} for work order ${workOrderId}`);
              result.sent++;
              result.results.push({ email, success: true });
              return { email, success: true };
            } else {
              const errorMsg = emailResult.error || 'Unknown error';
              this.logger.warn(`Failed to send email to ${email} for work order ${workOrderId}: ${errorMsg}`);
              result.failed++;
              result.results.push({ email, success: false, error: errorMsg });
              return { email, success: false, error: errorMsg };
            }
          } catch (error: any) {
            const errorMsg = error.message || 'Unknown error';
            this.logger.error(`Error sending email to ${email} for work order ${workOrderId}: ${errorMsg}`);
            result.failed++;
            result.results.push({ email, success: false, error: errorMsg });
            return { email, success: false, error: errorMsg };
          }
        });

        // Wait for ALL emails to complete before returning
        await Promise.all(emailPromises);

        // Set overall success based on whether all emails were sent
        result.success = result.failed === 0;
      } else {
        this.logger.log(`No active emails found, skipping automatic email for work order ${workOrderId}`);
      }
    } catch (error: any) {
      this.logger.error(`Error sending automatic emails for work order ${workOrderId}: ${error.message}`);
      result.success = false;
      if (result.totalEmails === 0) {
        result.results.push({ email: 'N/A', success: false, error: error.message });
      }
    }

    return result;
  }

  /**
   * Create a new work order (facility and staff/employee)
   */
  async create(createWorkOrderDto: CreateWorkOrderDto, facilityId: string, employeeId?: string) {
    // Verify facility exists
    const facility = await this.facilityModel.findById(facilityId).exec();
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${facilityId} not found`);
    }

    if (!facility.isActive || facility.isDeleted) {
      throw new BadRequestException('Facility is inactive or deleted');
    }

    // Generate work order number: WO102-000001, WO102-000002, etc.
    const facilityCode = (facility.code || 'WO').replace(/[^a-zA-Z0-9]/g, '') || 'WO';
    const prefix = `WO${facilityCode}-`;
    const latest = await this.workOrderModel
      .findOne({ facilityId: new Types.ObjectId(facilityId), workOrderNumber: new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\d+$`) })
      .sort({ workOrderNumber: -1 })
      .select('workOrderNumber')
      .lean()
      .exec();
    let nextSeq = 1;
    if (latest?.workOrderNumber) {
      const match = latest.workOrderNumber.match(/-(\d+)$/);
      if (match) nextSeq = parseInt(match[1], 10) + 1;
    }
    const workOrderNumber = `${prefix}${String(nextSeq).padStart(6, '0')}`;

    // Create work order
    const workOrderData: any = {
      workOrderNumber,
      ...createWorkOrderDto,
      requestDate: new Date(createWorkOrderDto.requestDate),
      facilityId: new Types.ObjectId(facilityId),
      status: 'pending',
    };

    // Track who created this work order (for employees to see only their own)
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      workOrderData.createdBy = new Types.ObjectId(employeeId);
    }

    // Convert categoryId string to ObjectId if provided and validate it exists
    if (createWorkOrderDto.categoryId) {
      if (!Types.ObjectId.isValid(createWorkOrderDto.categoryId)) {
        throw new BadRequestException('Invalid categoryId');
      }

      // Validate that the category exists and belongs to the facility
      try {
        await this.workOrderCategoryService.findOne(createWorkOrderDto.categoryId, facilityId);
      } catch (error) {
        if (error instanceof NotFoundException) {
          throw new BadRequestException(`Category with ID ${createWorkOrderDto.categoryId} not found or does not belong to this facility`);
        }
        throw error;
      }

      workOrderData.categoryId = new Types.ObjectId(createWorkOrderDto.categoryId);
    }

    const workOrder = new this.workOrderModel(workOrderData);

    const savedWorkOrder = await workOrder.save();

    this.logger.log(`Work order created: ${savedWorkOrder._id} by facility ${facilityId}`);

    // Send email to specified emails or active email addresses based on category
    // Send emails asynchronously in background (queue system) - don't wait for them
    this.sendWorkOrderEmails(savedWorkOrder._id.toString(), facilityId, createWorkOrderDto.emails)
      .catch(error => {
        this.logger.error(`Error sending work order emails in background: ${error.message}`);
      });

    // Return immediately without waiting for emails
    return savedWorkOrder;
  }

  /**
   * Get all work orders
   * - Admin sees all
   * - Facility sees all from their facility
   * - Staff/Employee sees only their own created work orders
   */
  async findAll(facilityId?: string, page: number = 1, limit: number = 10, startDate?: string, endDate?: string, employeeId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};

    // Filter by facility if provided
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    // For employees, filter to show only their own created work orders
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      query.createdBy = new Types.ObjectId(employeeId);
    }

    // Filter by date range if provided
    if (startDate || endDate) {
      query.requestDate = {};

      if (startDate) {
        const start = new Date(startDate);
        if (isNaN(start.getTime())) {
          throw new BadRequestException('Invalid startDate format');
        }
        // Set to start of day
        start.setHours(0, 0, 0, 0);
        query.requestDate.$gte = start;
      }

      if (endDate) {
        const end = new Date(endDate);
        if (isNaN(end.getTime())) {
          throw new BadRequestException('Invalid endDate format');
        }
        // Set to end of day
        end.setHours(23, 59, 59, 999);
        query.requestDate.$lte = end;
      }
    }

    const [workOrders, total] = await Promise.all([
      this.workOrderModel
        .find(query)
        .populate('facilityId', 'name code')
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 }) // Newest first
        .skip(skip)
        .limit(limit)
        .exec(),
      this.workOrderModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: workOrders,
    };
  }

  /**
   * Get a single work order by ID
   */
  async findOne(id: string, facilityId?: string, employeeId?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid work order ID');
    }

    const query: any = { _id: new Types.ObjectId(id) };

    // If facilityId provided, ensure work order belongs to that facility
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    // For employees, ensure they can only see their own created work orders
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      query.createdBy = new Types.ObjectId(employeeId);
    }

    const workOrder = await this.workOrderModel
      .findOne(query)
      .populate('facilityId', 'name code')
      .populate('categoryId', 'name')
      .exec();

    if (!workOrder) {
      throw new NotFoundException(`Work order with ID ${id} not found`);
    }

    return workOrder;
  }

  /**
   * Update a work order
   */
  async update(id: string, updateWorkOrderDto: UpdateWorkOrderDto, facilityId?: string, employeeId?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid work order ID');
    }

    const query: any = { _id: new Types.ObjectId(id) };

    // If facilityId provided, ensure work order belongs to that facility
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    // For employees, ensure they can only update their own created work orders
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      query.createdBy = new Types.ObjectId(employeeId);
    }

    const workOrder = await this.workOrderModel.findOne(query).exec();
    if (!workOrder) {
      throw new NotFoundException(`Work order with ID ${id} not found`);
    }

    const previousStatus: string | undefined = workOrder.status;

    // Prepare update data - only include fields that are actually provided
    const updateData: any = {};

    // Only update fields that are provided (not undefined)
    if (updateWorkOrderDto.email !== undefined) {
      updateData.email = updateWorkOrderDto.email;
    }
    if (updateWorkOrderDto.firstName !== undefined) {
      updateData.firstName = updateWorkOrderDto.firstName;
    }
    if (updateWorkOrderDto.lastName !== undefined) {
      updateData.lastName = updateWorkOrderDto.lastName;
    }
    if (updateWorkOrderDto.title !== undefined) {
      updateData.title = updateWorkOrderDto.title;
    }
    if (updateWorkOrderDto.floor !== undefined) {
      updateData.floor = updateWorkOrderDto.floor;
    }
    if (updateWorkOrderDto.roomNo !== undefined) {
      updateData.roomNo = updateWorkOrderDto.roomNo;
    }
    if (updateWorkOrderDto.bedNo !== undefined) {
      updateData.bedNo = updateWorkOrderDto.bedNo;
    }
    if (updateWorkOrderDto.priorityLevel !== undefined) {
      updateData.priorityLevel = updateWorkOrderDto.priorityLevel;
    }
    if (updateWorkOrderDto.categoryId !== undefined) {
      if (updateWorkOrderDto.categoryId === null || updateWorkOrderDto.categoryId === '') {
        updateData.categoryId = undefined;
      } else {
        if (!Types.ObjectId.isValid(updateWorkOrderDto.categoryId)) {
          throw new BadRequestException('Invalid categoryId');
        }

        // Get facilityId from work order if not provided in filter
        const workOrderFacilityId = facilityId || workOrder.facilityId.toString();

        // Validate that the category exists and belongs to the facility
        try {
          await this.workOrderCategoryService.findOne(updateWorkOrderDto.categoryId, workOrderFacilityId);
        } catch (error) {
          if (error instanceof NotFoundException) {
            throw new BadRequestException(`Category with ID ${updateWorkOrderDto.categoryId} not found or does not belong to this facility`);
          }
          throw error;
        }

        updateData.categoryId = new Types.ObjectId(updateWorkOrderDto.categoryId);
      }
    }
    if (updateWorkOrderDto.description !== undefined) {
      updateData.description = updateWorkOrderDto.description;
    }
    if (updateWorkOrderDto.workCompletedBy !== undefined) {
      updateData.workCompletedBy = updateWorkOrderDto.workCompletedBy;
    }
    if (updateWorkOrderDto.completedWorkInspected !== undefined) {
      updateData.completedWorkInspected = updateWorkOrderDto.completedWorkInspected;
    }
    if (updateWorkOrderDto.status !== undefined) {
      updateData.status = updateWorkOrderDto.status;
    }

    // Convert date strings to Date objects if provided
    if (updateWorkOrderDto.requestDate !== undefined) {
      updateData.requestDate = new Date(updateWorkOrderDto.requestDate);
    }
    if (updateWorkOrderDto.completedDate !== undefined) {
      try {
        let dateStr = updateWorkOrderDto.completedDate.trim();

        // Handle "MM-DD-YYYY" format (e.g., "01-15-2026")
        if (/^\d{2}-\d{2}-\d{4}$/.test(dateStr)) {
          const [month, day, year] = dateStr.split('-');
          dateStr = `${year}-${month}-${day}`;
        }

        // If format is "YYYY-MM-DDTHH:mm" (missing seconds), add ":00"
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(dateStr)) {
          dateStr = dateStr + ':00';
        }
        // If format is "YYYY-MM-DDTHH:mm:ss" but missing timezone, add 'Z' for UTC
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(dateStr)) {
          dateStr = dateStr + 'Z';
        }
        const dateObj = new Date(dateStr);
        if (isNaN(dateObj.getTime())) {
          throw new BadRequestException(`Invalid completedDate format: ${updateWorkOrderDto.completedDate}`);
        }
        updateData.completedDate = dateObj;
      } catch (error) {
        if (error instanceof BadRequestException) {
          throw error;
        }
        throw new BadRequestException(`Invalid completedDate format: ${updateWorkOrderDto.completedDate}`);
      }
    }
    if (updateWorkOrderDto.completedWorkInspectedDate !== undefined) {
      if (!updateWorkOrderDto.completedWorkInspectedDate || updateWorkOrderDto.completedWorkInspectedDate === '') {
        updateData.completedWorkInspectedDate = null;
      } else {
        const dateObj = new Date(updateWorkOrderDto.completedWorkInspectedDate);
        if (isNaN(dateObj.getTime())) {
          throw new BadRequestException(`Invalid completedWorkInspectedDate format: ${updateWorkOrderDto.completedWorkInspectedDate}`);
        }
        updateData.completedWorkInspectedDate = dateObj;
      }
    }

    // Update work order - only update fields that were provided
    Object.keys(updateData).forEach(key => {
      (workOrder as any)[key] = updateData[key];
    });
    const updatedWorkOrder = await workOrder.save();

    this.logger.log(`Work order updated: ${id}`);

    // If status changed, record history entry
    if (updateData.status && updateData.status !== previousStatus) {
      try {
        await this.workOrderHistoryModel.create({
          workOrderId: updatedWorkOrder._id,
          facilityId: updatedWorkOrder.facilityId,
          fromStatus: previousStatus,
          toStatus: updateData.status,
          changedAt: new Date(),
        } as Partial<WorkOrderHistory>);
        this.logger.log(
          `Work order status history recorded for ${id}: ${previousStatus || 'N/A'} -> ${updateData.status}`,
        );
      } catch (historyError: any) {
        // Do not block the main update if history logging fails
        this.logger.error(
          `Failed to record work order history for ${id}: ${historyError.message}`,
        );
      }
    }

    // Send email to active email addresses after update
    // Use specified emails if provided, otherwise use category-based filtering
    // Send emails asynchronously in background (queue system) - don't wait for them
    const workOrderFacilityId = updatedWorkOrder.facilityId.toString();
    this.sendWorkOrderEmails(id, workOrderFacilityId, updateWorkOrderDto.emails)
      .catch(error => {
        this.logger.error(`Error sending work order emails in background: ${error.message}`);
      });

    // Return immediately without waiting for emails
    return updatedWorkOrder;
  }

  /**
   * Get status change history for a work order
   */
  async getHistory(workOrderId: string, facilityId?: string, employeeId?: string) {
    if (!Types.ObjectId.isValid(workOrderId)) {
      throw new BadRequestException('Invalid work order ID');
    }

    // First check if work order exists and if employee can access it
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      const workOrderQuery: any = { _id: new Types.ObjectId(workOrderId) };
      if (facilityId) {
        workOrderQuery.facilityId = new Types.ObjectId(facilityId);
      }
      workOrderQuery.createdBy = new Types.ObjectId(employeeId);

      const workOrder = await this.workOrderModel.findOne(workOrderQuery).exec();
      if (!workOrder) {
        throw new NotFoundException(`Work order with ID ${workOrderId} not found`);
      }
    }

    const query: any = { workOrderId: new Types.ObjectId(workOrderId) };

    if (facilityId && Types.ObjectId.isValid(facilityId)) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    const history = await this.workOrderHistoryModel
      .find(query)
      .sort({ changedAt: 1, createdAt: 1 })
      .lean()
      .exec();

    return history;
  }

  /**
   * Get all work order history records (admin sees all, facility sees only their own)
   */
  async getAllHistory(facilityId?: string, page: number = 1, limit: number = 10) {
    const skip = (page - 1) * limit;
    const query: any = {};

    // Filter by facility if provided
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    const [historyRecords, total] = await Promise.all([
      this.workOrderHistoryModel
        .find(query)
        .populate('workOrderId', 'workOrderNumber title status firstName lastName email')
        .populate('facilityId', 'name code')
        .sort({ changedAt: -1, createdAt: -1 }) // Most recent first
        .skip(skip)
        .limit(limit)
        .exec(),
      this.workOrderHistoryModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: historyRecords,
    };
  }

  /**
   * Get all work orders with their complete history
   * - Admin: sees all work orders (can filter by facilityId query param)
   * - Facility: sees only their own work orders
   */
  async findAllWithHistory(facilityId?: string, page: number = 1, limit: number = 10, employeeId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};

    // Filter by facility if provided
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    // For employees, filter to show only their own created work orders
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      query.createdBy = new Types.ObjectId(employeeId);
    }

    const [workOrders, total] = await Promise.all([
      this.workOrderModel
        .find(query)
        .populate('facilityId', 'name code')
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 }) // Newest first
        .skip(skip)
        .limit(limit)
        .exec(),
      this.workOrderModel.countDocuments(query).exec(),
    ]);

    // Fetch history for each work order
    const workOrdersWithHistory = await Promise.all(
      workOrders.map(async (workOrder) => {
        const history = await this.workOrderHistoryModel
          .find({ workOrderId: workOrder._id })
          .sort({ changedAt: 1, createdAt: 1 }) // Oldest first
          .lean()
          .exec();

        const workOrderObj = workOrder.toObject();
        return {
          ...workOrderObj,
          history: history || [],
        };
      }),
    );

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: workOrdersWithHistory,
    };
  }

  /**
   * Delete a work order
   */
  async remove(id: string, facilityId?: string, employeeId?: string) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid work order ID');
    }

    const query: any = { _id: new Types.ObjectId(id) };

    // If facilityId provided, ensure work order belongs to that facility
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
    }

    // For employees, ensure they can only delete their own created work orders
    if (employeeId && Types.ObjectId.isValid(employeeId)) {
      query.createdBy = new Types.ObjectId(employeeId);
    }

    const workOrder = await this.workOrderModel.findOneAndDelete(query).exec();

    if (!workOrder) {
      throw new NotFoundException(`Work order with ID ${id} not found`);
    }

    this.logger.log(`Work order deleted: ${id}`);

    return {
      message: 'Work order deleted successfully',
      id: id,
    };
  }

  /**
   * Send work order details via email (queued in background - returns immediately)
   */
  async sendWorkOrderEmail(sendWorkOrderEmailDto: SendWorkOrderEmailDto) {
    const { workOrderId, emails } = sendWorkOrderEmailDto;

    if (!Types.ObjectId.isValid(workOrderId)) {
      throw new BadRequestException('Invalid work order ID');
    }

    // Fetch work order with populated facility and category
    const workOrder = await this.workOrderModel
      .findById(workOrderId)
      .populate('facilityId', 'name code address city state zipCode')
      .populate('categoryId', 'name')
      .exec();

    if (!workOrder) {
      throw new NotFoundException(`Work order with ID ${workOrderId} not found`);
    }

    const workOrderData = workOrder.toObject();
    const facility = workOrderData.facilityId as any;
    const categoryData = workOrderData.categoryId as any;
    const categoryName = categoryData?.name || null;

    // Format dates
    const formatDate = (date: Date | undefined): string => {
      if (!date) return 'N/A';
      const d = new Date(date);
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const year = d.getFullYear();
      return `${month}-${day}-${year}`;
    };

    const formatDateTime = (date: Date | undefined): string => {
      if (!date) return 'N/A';
      const d = new Date(date);
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${month}-${day}-${year} ${hours}:${minutes}`;
    };

    // Build location string
    const locationParts: string[] = [];
    if (workOrderData.floor) locationParts.push(`Floor ${workOrderData.floor}`);
    if (workOrderData.roomNo) locationParts.push(`Room ${workOrderData.roomNo}`);
    if (workOrderData.bedNo) locationParts.push(`Bed ${workOrderData.bedNo}`);
    const location = locationParts.length > 0 ? locationParts.join(', ') : 'N/A';

    // Priority level display
    const priorityDisplay = workOrderData.priorityLevel
      ? workOrderData.priorityLevel.charAt(0).toUpperCase() + workOrderData.priorityLevel.slice(1)
      : 'N/A';

    // Status display
    const statusDisplay = workOrderData.status
      ? workOrderData.status.charAt(0).toUpperCase() + workOrderData.status.slice(1).replace('_', ' ')
      : 'N/A';

    const subject = `Work Order Details - ${workOrderData.title}${categoryName ? ` [${categoryName}]` : ''}`;
    const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Work Order Details</title>
        </head>
        <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 700px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
          <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
            <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
            <p style="color: #ffffff; margin: 10px 0 0 0; font-size: 16px;">Work Order Details</p>
          </div>
          <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <p style="color: #667eea; font-size: 14px; font-weight: bold; margin: 0 0 8px 0;">Work Order ID: ${workOrderData.workOrderNumber || workOrderData._id?.toString() || workOrderId}</p>
            <h2 style="color: #667eea; margin-top: 0; font-size: 24px; border-bottom: 2px solid #667eea; padding-bottom: 10px;">${workOrderData.title || 'N/A'}</h2>
            
            <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
              <h3 style="color: #667eea; margin-top: 0; font-size: 18px;">Work Order Information</h3>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Work Order ID:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.workOrderNumber || workOrderData._id?.toString() || workOrderId}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Title:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.title || 'N/A'}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Requester Name:</td>
                  <td style="padding: 10px 0; color: #555;">${[workOrderData.firstName, workOrderData.lastName].filter(Boolean).join(' ').trim() || 'N/A'}</td>
                </tr>
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Status:</td>
                  <td style="padding: 10px 0; color: #555;">
                    <span style="background-color: ${workOrderData.status === 'completed' ? '#28a745' : workOrderData.status === 'in_progress' ? '#ffc107' : workOrderData.status === 'cancelled' ? '#dc3545' : '#6c757d'}; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: bold;">
                      ${statusDisplay}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Priority Level:</td>
                  <td style="padding: 10px 0; color: #555;">
                    <span style="background-color: ${workOrderData.priorityLevel === 'urgent' ? '#dc3545' : workOrderData.priorityLevel === 'high' ? '#fd7e14' : workOrderData.priorityLevel === 'medium' ? '#ffc107' : '#28a745'}; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: bold;">
                      ${priorityDisplay}
                    </span>
                  </td>
                </tr>
                ${categoryName ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Category:</td>
                  <td style="padding: 10px 0; color: #555;">${categoryName}</td>
                </tr>
                ` : ''}
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Request Date:</td>
                  <td style="padding: 10px 0; color: #555;">${formatDateTime(workOrderData.requestDate)}</td>
                </tr>
              </table>
            </div>

            <div style="background-color: #e7f3ff; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #2196F3;">
              <h3 style="color: #2196F3; margin-top: 0; font-size: 18px;">Location Details</h3>
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Facility:</td>
                  <td style="padding: 10px 0; color: #555;">${facility?.name || 'N/A'}</td>
                </tr>
                ${facility?.address ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Address:</td>
                  <td style="padding: 10px 0; color: #555;">${facility.address}${facility.city ? `, ${facility.city}` : ''}${facility.state ? `, ${facility.state}` : ''}${facility.zipCode ? ` ${facility.zipCode}` : ''}</td>
                </tr>
                ` : ''}
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Location:</td>
                  <td style="padding: 10px 0; color: #555;">${location}</td>
                </tr>
                ${workOrderData.floor ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Floor:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.floor}</td>
                </tr>
                ` : ''}
                ${workOrderData.roomNo ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Room Number:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.roomNo}</td>
                </tr>
                ` : ''}
                ${workOrderData.bedNo ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Bed Number:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.bedNo}</td>
                </tr>
                ` : ''}
              </table>
            </div>

            ${workOrderData.description ? `
            <div style="background-color: #fff3cd; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #ffc107;">
              <h3 style="color: #856404; margin-top: 0; font-size: 18px;">Description</h3>
              <p style="color: #856404; margin: 0; white-space: pre-wrap;">${workOrderData.description}</p>
            </div>
            ` : ''}

            ${workOrderData.workCompletedBy || workOrderData.completedDate ? `
            <div style="background-color: #d1ecf1; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #0c5460;">
              <h3 style="color: #0c5460; margin-top: 0; font-size: 18px;">Completion Details</h3>
              <table style="width: 100%; border-collapse: collapse;">
                ${workOrderData.workCompletedBy ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333; width: 180px;">Completed By:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.workCompletedBy}</td>
                </tr>
                ` : ''}
                ${workOrderData.completedDate ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Completed Date:</td>
                  <td style="padding: 10px 0; color: #555;">${formatDateTime(workOrderData.completedDate)}</td>
                </tr>
                ` : ''}
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Work Inspected:</td>
                  <td style="padding: 10px 0; color: #555;">${workOrderData.completedWorkInspected ? 'Yes' : 'No'}</td>
                </tr>
                ${workOrderData.completedWorkInspectedDate ? `
                <tr>
                  <td style="padding: 10px 0; font-weight: bold; color: #333;">Inspection Date:</td>
                  <td style="padding: 10px 0; color: #555;">${formatDateTime(workOrderData.completedWorkInspectedDate)}</td>
                </tr>
                ` : ''}
              </table>
            </div>
            ` : ''}

            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
            
            <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
              This is an automated message from Ezattain. Please do not reply to this email.<br>
              For any questions or concerns, please contact your administrator.
            </p>
          </div>
        </body>
        </html>
      `;
    const text = `
        Work Order Details - ${workOrderData.title || 'N/A'}

        Work Order Information:
        Work Order ID: ${workOrderData.workOrderNumber || workOrderData._id?.toString() || workOrderId}
        Title: ${workOrderData.title || 'N/A'}
        Requester Name: ${[workOrderData.firstName, workOrderData.lastName].filter(Boolean).join(' ').trim() || 'N/A'}
        Status: ${statusDisplay}
        Priority Level: ${priorityDisplay}
        ${categoryName ? `Category: ${categoryName}\n` : ''}Request Date: ${formatDateTime(workOrderData.requestDate)}

        Location Details:
        Facility: ${facility?.name || 'N/A'}
        ${facility?.address ? `Address: ${facility.address}${facility.city ? `, ${facility.city}` : ''}${facility.state ? `, ${facility.state}` : ''}${facility.zipCode ? ` ${facility.zipCode}` : ''}\n` : ''}Location: ${location}
        ${workOrderData.floor ? `Floor: ${workOrderData.floor}\n` : ''}${workOrderData.roomNo ? `Room Number: ${workOrderData.roomNo}\n` : ''}${workOrderData.bedNo ? `Bed Number: ${workOrderData.bedNo}\n` : ''}
        ${workOrderData.description ? `Description:\n${workOrderData.description}\n\n` : ''}${workOrderData.workCompletedBy || workOrderData.completedDate ? `
        Completion Details:
        ${workOrderData.workCompletedBy ? `Completed By: ${workOrderData.workCompletedBy}\n` : ''}${workOrderData.completedDate ? `Completed Date: ${formatDateTime(workOrderData.completedDate)}\n` : ''}Work Inspected: ${workOrderData.completedWorkInspected ? 'Yes' : 'No'}
        ${workOrderData.completedWorkInspectedDate ? `Inspection Date: ${formatDateTime(workOrderData.completedWorkInspectedDate)}\n` : ''}
        ` : ''}
        This is an automated message from Ezattain. Please do not reply to this email.
        For any questions or concerns, please contact your administrator.
      `;

    // Queue emails in background - don't wait for send
    emails.forEach((toEmail) => {
      this.emailService
        .sendEmail({ to: toEmail, subject, html, text })
        .then((result) => {
          if (result.success) {
            this.logger.log(`Work order details email sent to ${toEmail} for work order ${workOrderId}`);
          } else {
            this.logger.error(`Failed to send work order email to ${toEmail}: ${result.error || 'Unknown error'}`);
          }
        })
        .catch((err) => this.logger.error(`Failed to send work order email to ${toEmail}: ${err?.message || err}`));
    });

    this.logger.log(`Queued ${emails.length} work order detail email(s) for work order ${workOrderId}`);

    return {
      success: true,
      message: 'Emails queued for sending',
      workOrderId,
      count: emails.length,
      emails,
    };
  }
}
