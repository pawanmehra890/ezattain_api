import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException, UnauthorizedException, InternalServerErrorException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import * as XLSX from 'xlsx';
import { Employee, EmployeeDocument } from './entities/employee.entity';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateEmployeeProfileDto } from './dto/update-employee-profile.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { Department, DepartmentDocument } from '../departments/entities/department.entity';
import { EmailService } from '../email/email.service';

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
    @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
    private readonly emailService: EmailService,
  ) {
    // Fix phone index to be compound unique (phone + facilityId) instead of global unique
    this.fixPhoneIndex().catch(error => {
      this.logger.warn(`Failed to fix phone index: ${error.message}`);
    });
  }

  /**
   * Ensure phone index is compound unique (phone + facilityId) to allow same phone in different facilities
   */
  private async fixPhoneIndex() {
    try {
      // Drop existing phone index if it exists (the old global unique index)
      try {
        await this.employeeModel.collection.dropIndex('phone_1');
        this.logger.log('Dropped existing phone index');
      } catch (error: any) {
        // Index might not exist, which is fine
        if (error.code !== 27) { // 27 = IndexNotFound
          this.logger.warn(`Error dropping phone index: ${error.message}`);
        }
      }

      // Create compound unique index on phone + facilityId
      // This allows the same phone number in different facilities, but unique within each facility
      await this.employeeModel.collection.createIndex(
        { phone: 1, facilityId: 1 },
        { unique: true, name: 'phone_1_facilityId_1' }
      );
      this.logger.log('Created compound unique index on phone + facilityId');
    } catch (error: any) {
      this.logger.error(`Error fixing phone index: ${error.message}`);
      // Don't throw - allow service to continue even if index fix fails
    }
  }

  async create(createEmployeeDto: CreateEmployeeDto, facilityId: string) {
    // facilityId is required (comes from token)
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required. Please ensure you are authenticated as a facility user.');
    }

    // Check if facility exists
    const facility = await this.facilityModel.findById(facilityId);
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${facilityId} not found`);
    }

    // Check if email already exists within the same facility
    const existingEmployeeByEmail = await this.employeeModel.findOne({
      email: createEmployeeDto.email,
      facilityId: facilityId
    });
    if (existingEmployeeByEmail) {
      throw new ConflictException(`Employee with email ${createEmployeeDto.email} already exists in this facility`);
    }

    // Check if phone already exists within the same facility
    const existingEmployeeByPhone = await this.employeeModel.findOne({
      phone: createEmployeeDto.phone,
      facilityId: facilityId
    });
    if (existingEmployeeByPhone) {
      throw new ConflictException(`Employee with phone ${createEmployeeDto.phone} already exists in this facility`);
    }

    // Check if email already exists in auth users (globally unique)
    const existingUser = await this.authUserModel.findOne({ email: createEmployeeDto.email });
    if (existingUser) {
      throw new ConflictException(`User with email ${createEmployeeDto.email} already exists`);
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(createEmployeeDto.password, 10);

    // Create auth user with facilityId
    const authUser = await this.authUserModel.create({
      email: createEmployeeDto.email,
      password: hashedPassword,
      role: 'staff',
      isActive: true,
      facilityId: facilityId, // Set facilityId in auth user
    });

    this.logger.log(`Auth user created for employee: ${createEmployeeDto.email}`);

    // Create employee
    const employee = await this.employeeModel.create({
      fullName: createEmployeeDto.fullName,
      email: createEmployeeDto.email,
      phone: createEmployeeDto.phone,
      department: createEmployeeDto.department,
      sex: createEmployeeDto.sex, // 0 for male, 1 for female
      facilityId: facilityId,
      status: createEmployeeDto.status || 'active',
      password: hashedPassword,
      role: 'staff',
      isActive: true,
    });

    this.logger.log(`Employee created: ${createEmployeeDto.fullName} (${createEmployeeDto.email})`);

    // Populate facility info
    await employee.populate('facilityId', 'name code');

    // Return employee without password
    const { password, ...employeeWithoutPassword } = employee.toObject();

    // Enrich with department name
    const [enriched] = await this.enrichWithDepartmentName([employeeWithoutPassword]);

    // Get department name from department table if department ID exists
    let departmentName: string | undefined = undefined;
    if (createEmployeeDto.department) {
      const deptId = Number(createEmployeeDto.department);
      if (!isNaN(deptId)) {
        const department = await this.departmentModel.findOne({ id: deptId }).select('name').lean().exec();
        if (department) {
          departmentName = department.name;
        }
      }
    }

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

    // Send email notification to employee with account credentials
    // Send email asynchronously in background (queue system) - don't wait for it
    this.emailService.sendAccountCredentialsEmail(
      createEmployeeDto.email,
      createEmployeeDto.fullName,
      createEmployeeDto.email,
      createEmployeeDto.password,
      'created',
      'employee',
      {
        phone: createEmployeeDto.phone,
        department: departmentName || createEmployeeDto.department, // Use department name if found, otherwise use the ID
        sex: createEmployeeDto.sex,
        status: createEmployeeDto.status || 'active',
      },
      customFromEmail,
      customFromName,
    ).then(emailResult => {
      if (emailResult && emailResult.success) {
        this.logger.log(`Account creation email sent successfully to ${createEmployeeDto.email}`);
      } else {
        this.logger.warn(`Failed to send account creation email to ${createEmployeeDto.email}: ${emailResult?.error || 'Unknown error'}`);
      }
    }).catch(error => {
      // Don't fail employee creation if email sending fails, but log the error
      this.logger.error(`Error sending account creation email to ${createEmployeeDto.email}: ${error.message}`);
    });

    return {
      message: 'Employee created successfully',
      employee: enriched,
      authUser: {
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  // Get employees with optional filters:
  // - facilityId: filter by facility
  // - departmentId: filter by department (Yunatt dept id)
  // - showDeleted: if true, show all employees including deleted (admin only); if false, exclude deleted (facility users)
  // - search: search in both phone and email fields (partial match, case-insensitive)
  async findAll(facilityId?: string, departmentId?: string, showDeleted: boolean = false, search?: string) {
    const baseConditions: any = {};

    // Only show deleted employees if showDeleted is true (admin)
    if (!showDeleted) {
      baseConditions.isDeleted = { $ne: true }; // Exclude deleted employees for facility users
    }
    if (facilityId) {
      baseConditions.facilityId = facilityId;
    }
    if (departmentId) {
      // department field stores the department id from Yunatt as string/number
      baseConditions.department = departmentId;
    }

    let finalQuery: any;
    if (search) {
      const searchTrimmed = search.trim();
      // Search in fullName, phone, and email fields (partial match, case-insensitive)
      const searchConditions = [
        { fullName: { $regex: searchTrimmed, $options: 'i' } },
        { phone: { $regex: searchTrimmed, $options: 'i' } },
        { email: { $regex: searchTrimmed, $options: 'i' } },
      ];

      // Combine base conditions with search using $and
      if (Object.keys(baseConditions).length > 0) {
        finalQuery = {
          $and: [
            baseConditions,
            { $or: searchConditions },
          ],
        };
      } else {
        // No base conditions, just use $or for search
        finalQuery = { $or: searchConditions };
      }
    } else {
      // No search, just use base conditions
      finalQuery = baseConditions;
    }

    const employees = await this.employeeModel
      .find(finalQuery)
      .select('-password')
      .populate('facilityId', 'name code')
      .sort({ createdAt: -1 }) // Latest first (descending order)
      .lean()
      .exec();

    // Map department (which currently holds department ID) to department name
    // Also update status to "deleted" for deleted employees (only if showDeleted is true)
    const enriched = await this.enrichWithDepartmentName(employees);
    return enriched.map(emp => ({
      ...emp,
      status: emp.isDeleted ? 'deleted' : emp.status,
    }));
  }

  async findOne(id: string, facilityId?: string, showDeleted: boolean = false) {
    const query: any = { _id: id };
    // Only show deleted employees if showDeleted is true (admin)
    if (!showDeleted) {
      query.isDeleted = { $ne: true }; // Exclude deleted employees for facility users
    }
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('facilityId', 'name code')
      .lean()
      .exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${facilityId ? ' in this facility' : ''}`);
    }
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return {
      ...enriched,
      status: enriched.isDeleted ? 'deleted' : enriched.status,
    };
  }

  async findByFacility(facilityId: string, departmentId?: string, showDeleted: boolean = false, search?: string) {
    return this.findAll(facilityId, departmentId, showDeleted, search);
  }

  /**
   * Get all active employee emails with name (admin only).
   * Returns only employees that are not deleted and are active.
   * Optional facilityId: when provided, returns only active employees of that facility.
   */
  async getActiveEmployeeEmails(facilityId?: string): Promise<{ employees: Array<{ email: string; fullName: string; facilityId: string }>; count: number }> {
    try {
      const query: any = {
        isDeleted: { $ne: true },
        isActive: true,
      };
      if (facilityId) {
        const trimmed = String(facilityId).trim();
        if (!trimmed || !Types.ObjectId.isValid(trimmed)) {
          throw new BadRequestException('Invalid facility ID');
        }
        query.facilityId = trimmed;
      }

      const employees = await this.employeeModel
        .find(query)
        .select('email fullName facilityId')
        .exec();

      const list = employees
        .filter((doc) => doc && doc.email)
        .map((doc) => {
          const sid = doc.facilityId;
          const facilityIdStr = sid ? (typeof sid === 'string' ? sid : (sid as any).toString()) : '';
          return {
            email: doc.email,
            fullName: doc.fullName || '',
            facilityId: facilityIdStr,
          };
        });
      return { employees: list, count: list.length };
    } catch (error: any) {
      this.logger.error(`getActiveEmployeeEmails error: ${error?.message}`, error?.stack);
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new InternalServerErrorException(error?.message || 'Failed to get active employee emails');
    }
  }

  async findByEmail(email: string, facilityId?: string, showDeleted: boolean = false) {
    const query: any = { email };
    // Only show deleted employees if showDeleted is true (admin)
    if (!showDeleted) {
      query.isDeleted = { $ne: true }; // Exclude deleted employees for facility users
    }
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('facilityId', 'name code')
      .lean()
      .exec();
    if (!employee) return null;
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return {
      ...enriched,
      status: enriched.isDeleted ? 'deleted' : enriched.status,
    };
  }

  async findByPhone(phone: string, facilityId?: string, showDeleted: boolean = false) {
    const query: any = { phone };
    // Only show deleted employees if showDeleted is true (admin)
    if (!showDeleted) {
      query.isDeleted = { $ne: true }; // Exclude deleted employees for facility users
    }
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('facilityId', 'name code')
      .lean()
      .exec();
    if (!employee) return null;
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return {
      ...enriched,
      status: enriched.isDeleted ? 'deleted' : enriched.status,
    };
  }

  // Get employee data by email (for "me" endpoint)
  async getEmployeeData(email: string) {
    const employee = await this.employeeModel
      .findOne({ email, role: 'staff', isDeleted: { $ne: true } })
      .select('-password')
      .populate({
        path: 'facilityId',
        select: 'name code logo profileLogo',
        populate: {
          path: 'organisationId',
          select: 'name logo isActive',
        },
      })
      .lean()
      .exec();

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (!employee.isActive) {
      throw new BadRequestException('Employee account is inactive');
    }

    const [enriched] = await this.enrichWithDepartmentName([employee]);

    // Get facility logo and profile logo (similar to login response)
    const facility = employee.facilityId as any;
    const logo = facility?.organisationId?.isActive
      ? (facility?.organisationId?.logo || facility?.logo)
      : facility?.logo;
    const profileLogo = facility?.profileLogo;

    return {
      ...enriched,
      status: enriched.isDeleted ? 'deleted' : enriched.status,
      logo, // Facility logo (organization logo if active, otherwise facility logo)
      profileLogo, // Facility profile logo
      organisationName: facility?.organisationId?.name ?? null, // Organisation the facility is connected to
    };
  }

  // Update employee profile (including password) by email
  async updateEmployeeProfile(email: string, updateProfileDto: UpdateEmployeeProfileDto) {
    const employee = await this.employeeModel.findOne({ email, role: 'staff' }).exec();
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }
    if (employee.isDeleted) {
      throw new BadRequestException('Employee account is deleted and cannot be updated');
    }
    if (!employee.isActive) {
      throw new BadRequestException('Employee account is inactive');
    }

    // Check if email is being updated and if it already exists
    if (updateProfileDto.email && updateProfileDto.email !== employee.email) {
      const existingEmployeeByEmail = await this.employeeModel.findOne({
        email: updateProfileDto.email,
        _id: { $ne: employee._id },
        facilityId: employee.facilityId,
      });
      if (existingEmployeeByEmail) {
        throw new ConflictException(`Employee with email ${updateProfileDto.email} already exists in this facility`);
      }

      // Also check auth users (email must be globally unique)
      const existingAuthUser = await this.authUserModel.findOne({
        email: updateProfileDto.email,
      });
      if (existingAuthUser) {
        throw new ConflictException(`User with email ${updateProfileDto.email} already exists`);
      }
    }

    // Check if phone is being updated and if it already exists
    if (updateProfileDto.phone && updateProfileDto.phone !== employee.phone) {
      const existingEmployeeByPhone = await this.employeeModel.findOne({
        phone: updateProfileDto.phone,
        _id: { $ne: employee._id },
        facilityId: employee.facilityId,
      });
      if (existingEmployeeByPhone) {
        throw new ConflictException(`Employee with phone ${updateProfileDto.phone} already exists in this facility`);
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (updateProfileDto.fullName !== undefined) updateData.fullName = updateProfileDto.fullName;
    if (updateProfileDto.email !== undefined) updateData.email = updateProfileDto.email;
    if (updateProfileDto.phone !== undefined) updateData.phone = updateProfileDto.phone;
    if (updateProfileDto.department !== undefined) updateData.department = updateProfileDto.department;
    if (updateProfileDto.sex !== undefined) updateData.sex = updateProfileDto.sex;
    if (updateProfileDto.status !== undefined) updateData.status = updateProfileDto.status;
    if (updateProfileDto.profilePicture !== undefined) updateData.profilePicture = updateProfileDto.profilePicture;

    // Handle password update (also update auth user)
    if (updateProfileDto.password) {
      // Verify current password is provided and correct
      if (!updateProfileDto.currentPassword) {
        throw new BadRequestException('Current password is required when updating password');
      }

      // Verify current password against auth user password (employees use auth_users for login)
      const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
      if (!authUser) {
        throw new NotFoundException('Auth user not found for employee');
      }

      const isCurrentPasswordValid = await bcrypt.compare(updateProfileDto.currentPassword, authUser.password);
      if (!isCurrentPasswordValid) {
        throw new UnauthorizedException('Current password is incorrect');
      }

      const hashedPassword = await bcrypt.hash(updateProfileDto.password, 10);
      updateData.password = hashedPassword;

      // Update auth user password
      authUser.password = hashedPassword;
      await authUser.save();
      this.logger.log(`Auth user password updated for employee: ${employee.email}`);
    }

    // Update employee
    const updated = await this.employeeModel.findByIdAndUpdate(
      employee._id,
      updateData,
      { new: true, runValidators: true }
    ).select('-password').populate('facilityId', 'name code').lean().exec();

    if (!updated) {
      throw new NotFoundException('Failed to update employee');
    }

    // Update auth user email if it was changed
    if (updateProfileDto.email && updateProfileDto.email !== employee.email) {
      const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
      if (authUser) {
        authUser.email = updateProfileDto.email;
        await authUser.save();
        this.logger.log(`Auth user email updated from ${employee.email} to ${updateProfileDto.email}`);
      }
    }

    // Enrich with department info
    const [enriched] = await this.enrichWithDepartmentName([updated]);

    this.logger.log(`Employee profile updated: ${enriched.fullName} (${enriched.email})`);

    return {
      message: 'Employee profile updated successfully',
      employee: enriched,
    };
  }

  async bulkUpload(uploadExcelDto: UploadExcelDto, facilityId: string) {
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required for bulk upload');
    }

    // Verify facility exists
    const facility = await this.facilityModel.findById(facilityId);
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${facilityId} not found`);
    }
    try {
      // Convert Base64 to buffer - handle different Base64 formats
      let base64Data = uploadExcelDto.file;

      // Remove data URL prefix if present
      if (base64Data.includes(',')) {
        base64Data = base64Data.split(',')[1];
      } else {
        // Remove any data URL prefixes
        base64Data = base64Data.replace(
          /^data:application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet;base64,/,
          '',
        );
        base64Data = base64Data.replace(
          /^data:application\/vnd\.ms-excel;base64,/,
          '',
        );
        base64Data = base64Data.replace(/^data:.*;base64,/, '');
      }

      const buffer = Buffer.from(base64Data, 'base64');

      // Parse Excel file
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];

      // Convert to JSON
      const data = XLSX.utils.sheet_to_json(worksheet);

      if (!data || data.length === 0) {
        throw new BadRequestException('Excel file is empty');
      }

      // Process each row
      const results = {
        created: 0,
        skipped: 0,
        errors: [] as string[],
      };

      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any;
        const rowNumber = i + 2; // +2 because Excel rows start at 1 and we have header

        try {
          // Map Excel columns to DTO fields
          // Expected columns: Full Name, Email, Phone, Department, Sex, Status, Password
          // Note: facilityId comes from token parameter, not Excel or DTO
          const employeeData: CreateEmployeeDto = {
            fullName: row['Full Name'] || row['fullName'] || row['FullName'] || '',
            email: row['Email'] || row['email'] || '',
            phone: row['Phone'] || row['phone'] || row['Phone Number'] || '',
            department: row['Department'] || row['department'] || undefined,
            sex: row['Sex'] !== undefined ? parseInt(row['Sex']) : row['sex'] !== undefined ? parseInt(row['sex']) : undefined,
            // facilityId is NOT in DTO - it comes from token parameter
            status: row['Status'] || row['status'] || 'active',
            password: row['Password'] || row['password'] || 'defaultPassword123', // Default password if not provided
          };

          // Validate required fields
          if (!employeeData.fullName || !employeeData.email || !employeeData.phone) {
            results.errors.push(`Row ${rowNumber}: Missing required fields (Full Name, Email, or Phone)`);
            results.skipped++;
            continue;
          }

          // Validate sex field if provided
          if (employeeData.sex !== undefined && employeeData.sex !== 0 && employeeData.sex !== 1) {
            results.errors.push(`Row ${rowNumber}: Sex must be 0 (male) or 1 (female)`);
            results.skipped++;
            continue;
          }

          // Check if employee already exists within the same facility
          const existingEmployee = await this.employeeModel.findOne({
            facilityId: facilityId,
            $or: [
              { email: employeeData.email },
              { phone: employeeData.phone }
            ]
          });

          if (existingEmployee) {
            results.errors.push(`Row ${rowNumber}: Employee with email ${employeeData.email} or phone ${employeeData.phone} already exists`);
            results.skipped++;
            continue;
          }

          // Create employee using existing create method logic
          const hashedPassword = await bcrypt.hash(employeeData.password, 10);

          // Create auth user with facilityId
          const authUser = await this.authUserModel.create({
            email: employeeData.email,
            password: hashedPassword,
            role: 'staff',
            isActive: true,
            facilityId: facilityId, // Set facilityId in auth user
          });

          // Create employee
          await this.employeeModel.create({
            fullName: employeeData.fullName,
            email: employeeData.email,
            phone: employeeData.phone,
            department: employeeData.department,
            sex: employeeData.sex,
            facilityId: facilityId, // Use facilityId from token parameter (not from employeeData)
            status: employeeData.status || 'active',
            password: hashedPassword,
            role: 'staff',
            isActive: true,
          });

          results.created++;
        } catch (error) {
          results.errors.push(`Row ${rowNumber}: ${error.message || 'Unknown error'}`);
          results.skipped++;
        }
      }

      return {
        message: 'Bulk upload completed',
        results: {
          total: data.length,
          created: results.created,
          skipped: results.skipped,
          errors: results.errors,
        },
      };
    } catch (error) {
      this.logger.error(`Error processing bulk upload: ${error.message}`, error.stack);
      throw new BadRequestException(`Failed to process Excel file: ${error.message}`);
    }
  }

  async update(id: string, updateEmployeeDto: UpdateEmployeeDto, facilityId?: string) {
    // Find employee (include deleted - but we'll check if it's deleted and prevent updates)
    const query: any = { _id: id };
    if (facilityId) {
      query.facilityId = facilityId; // Filter by facility if provided
    }

    const employee = await this.employeeModel.findOne(query).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${facilityId ? ' in this facility' : ''}`);
    }

    // Prevent updating deleted employees
    if (employee.isDeleted) {
      throw new NotFoundException(`Employee with ID ${id} is deleted and cannot be updated`);
    }

    // Check if email is being updated and if it already exists
    if (updateEmployeeDto.email && updateEmployeeDto.email !== employee.email) {
      const existingEmployeeByEmail = await this.employeeModel.findOne({
        email: updateEmployeeDto.email,
        _id: { $ne: id },
        ...(facilityId ? { facilityId } : {}),
      });
      if (existingEmployeeByEmail) {
        throw new ConflictException(`Employee with email ${updateEmployeeDto.email} already exists${facilityId ? ' in this facility' : ''}`);
      }

      // Also check auth users (email must be globally unique)
      const existingAuthUser = await this.authUserModel.findOne({
        email: updateEmployeeDto.email,
        _id: { $ne: employee._id }, // Exclude current employee's auth user if we can find it
      });
      if (existingAuthUser) {
        throw new ConflictException(`User with email ${updateEmployeeDto.email} already exists`);
      }
    }

    // Check if phone is being updated and if it already exists
    if (updateEmployeeDto.phone && updateEmployeeDto.phone !== employee.phone) {
      const existingEmployeeByPhone = await this.employeeModel.findOne({
        phone: updateEmployeeDto.phone,
        _id: { $ne: id },
        ...(facilityId ? { facilityId } : {}),
      });
      if (existingEmployeeByPhone) {
        throw new ConflictException(`Employee with phone ${updateEmployeeDto.phone} already exists${facilityId ? ' in this facility' : ''}`);
      }
    }

    // Prepare update data
    const updateData: any = {};
    if (updateEmployeeDto.fullName !== undefined) updateData.fullName = updateEmployeeDto.fullName;
    if (updateEmployeeDto.email !== undefined) updateData.email = updateEmployeeDto.email;
    if (updateEmployeeDto.phone !== undefined) updateData.phone = updateEmployeeDto.phone;
    if (updateEmployeeDto.department !== undefined) updateData.department = updateEmployeeDto.department;
    if (updateEmployeeDto.sex !== undefined) updateData.sex = updateEmployeeDto.sex;
    if (updateEmployeeDto.status !== undefined) updateData.status = updateEmployeeDto.status;
    if (updateEmployeeDto.isActive !== undefined) updateData.isActive = updateEmployeeDto.isActive;

    // Handle password update (also update auth user)
    if (updateEmployeeDto.password) {
      const hashedPassword = await bcrypt.hash(updateEmployeeDto.password, 10);
      updateData.password = hashedPassword;

      // Update auth user password
      const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
      if (authUser) {
        authUser.password = hashedPassword;
        await authUser.save();
        this.logger.log(`Auth user password updated for employee: ${employee.email}`);
      }
    }

    // Update employee
    const updated = await this.employeeModel.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    ).lean().exec();

    if (!updated) {
      throw new NotFoundException(`Failed to update employee with ID ${id}`);
    }

    // Update auth user email if it was changed
    if (updateEmployeeDto.email && updateEmployeeDto.email !== employee.email) {
      const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
      if (authUser) {
        authUser.email = updateEmployeeDto.email;
        await authUser.save();
        this.logger.log(`Auth user email updated from ${employee.email} to ${updateEmployeeDto.email}`);
      }
    }

    // Update auth user isActive if employee isActive was changed
    if (updateEmployeeDto.isActive !== undefined) {
      const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
      if (authUser) {
        authUser.isActive = updateEmployeeDto.isActive;
        await authUser.save();
        this.logger.log(`Auth user isActive updated to ${updateEmployeeDto.isActive} for employee: ${employee.email}`);
      }
    }

    // Enrich with facility and department info
    const enrichedList = await this.enrichWithDepartmentName([
      await this.employeeModel
        .findById(updated._id)
        .select('-password')
        .populate('facilityId', 'name code')
        .lean()
        .exec(),
    ]);
    const employeeWithoutPassword = enrichedList[0];

    this.logger.log(`Employee updated: ${updated.fullName} (${updated.email})`);

    // Send comprehensive update email notification (non-blocking)
    // This will send email whenever any field is updated
    const finalEmail = updateEmployeeDto.email || employee.email;
    const finalName = updateEmployeeDto.fullName || employee.fullName;

    // Get department names for old and new department IDs
    const getDepartmentName = async (deptId: string | number | undefined): Promise<string | undefined> => {
      if (!deptId) return undefined;
      const deptIdNum = Number(deptId);
      if (isNaN(deptIdNum)) return undefined;
      const department = await this.departmentModel.findOne({ id: deptIdNum }).select('name').lean().exec();
      return department ? department.name : undefined;
    };

    const oldDeptId = employee.department;
    const newDeptId = updateEmployeeDto.department !== undefined ? updateEmployeeDto.department : employee.department;

    const [oldDepartmentName, newDepartmentName] = await Promise.all([
      getDepartmentName(oldDeptId),
      getDepartmentName(newDeptId),
    ]);

    // Prepare old and new data for comparison (use department names)
    const oldData = {
      email: employee.email,
      fullName: employee.fullName,
      phone: employee.phone,
      department: oldDepartmentName || oldDeptId, // Use name if found, otherwise ID
      sex: employee.sex,
      status: employee.status,
      isActive: employee.isActive,
    };

    const updatedData = {
      email: updateEmployeeDto.email || employee.email,
      fullName: updateEmployeeDto.fullName || employee.fullName,
      phone: updateEmployeeDto.phone || employee.phone,
      department: newDepartmentName || newDeptId, // Use name if found, otherwise ID
      sex: updateEmployeeDto.sex !== undefined ? updateEmployeeDto.sex : employee.sex,
      status: updateEmployeeDto.status || employee.status,
      isActive: updateEmployeeDto.isActive !== undefined ? updateEmployeeDto.isActive : employee.isActive,
      password: updateEmployeeDto.password || undefined, // Only include if password was updated
    };

    // Send comprehensive update email with all changes
    this.emailService.sendEmployeeUpdateEmail(
      finalEmail,
      finalName,
      updatedData,
      oldData,
    ).catch(error => {
      this.logger.error(`Failed to send employee update email: ${error.message}`);
    });

    return {
      message: 'Employee updated successfully',
      employee: {
        ...employeeWithoutPassword,
        status: employeeWithoutPassword.isDeleted ? 'deleted' : employeeWithoutPassword.status,
      },
    };
  }

  async softDelete(id: string, facilityId?: string) {
    const query: any = { _id: id, isDeleted: { $ne: true } }; // Don't allow deleting already deleted employees
    if (facilityId) {
      query.facilityId = facilityId; // Facility users can only delete their own employees
    }

    const employee = await this.employeeModel.findOne(query).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${facilityId ? ' in this facility' : ''} or already deleted`);
    }

    // Soft delete: set isDeleted to true and isActive to false
    const updatedEmployee = await this.employeeModel
      .findByIdAndUpdate(id, { isDeleted: true, isActive: false }, { new: true })
      .select('-password')
      .populate('facilityId', 'name code')
      .lean()
      .exec();

    if (!updatedEmployee) {
      throw new NotFoundException(`Employee with ID ${id} not found after update`);
    }

    // Also deactivate auth user associated with this employee
    const authUser = await this.authUserModel.findOne({ email: employee.email }).exec();
    if (authUser) {
      authUser.isActive = false;
      await authUser.save();
      this.logger.log(`Auth user deactivated for employee: ${employee.email}`);
    }

    // Enrich with department name
    const [enriched] = await this.enrichWithDepartmentName([updatedEmployee]);

    this.logger.log(`Employee soft deleted: ${employee.fullName} (${employee.email})`);

    return {
      message: 'Employee deleted successfully (soft delete)',
      employee: {
        ...enriched,
        status: 'deleted',
      },
    };
  }

  // Helper: Enrich employee objects with departmentId and departmentName
  private async enrichWithDepartmentName(
    employees: Array<any>,
  ): Promise<Array<any>> {
    if (!employees || employees.length === 0) return [];

    // Collect unique department IDs (stored in employee.department as string/number)
    const deptIds = [
      ...new Set(
        employees
          .map((e) => (e.department !== undefined && e.department !== null ? Number(e.department) : NaN))
          .filter((id) => !isNaN(id)),
      ),
    ];

    if (deptIds.length === 0) {
      // No department IDs, just return employees with departmentId and departmentName null
      return employees.map((e) => ({
        ...e,
        departmentId: e.department ?? null,
        departmentName: null,
      }));
    }

    const departments = await this.departmentModel
      .find({ id: { $in: deptIds } })
      .select('id name')
      .lean()
      .exec();

    const deptMap = new Map<number, string>();
    departments.forEach((d) => {
      if (d.id !== undefined && d.id !== null) {
        deptMap.set(d.id, d.name);
      }
    });

    return employees.map((e) => {
      const deptId =
        e.department !== undefined && e.department !== null ? Number(e.department) : undefined;
      const deptName = deptId !== undefined && !isNaN(deptId) ? deptMap.get(deptId) ?? null : null;

      return {
        ...e,
        departmentId: deptId ?? null,
        departmentName: deptName,
      };
    });
  }
}

