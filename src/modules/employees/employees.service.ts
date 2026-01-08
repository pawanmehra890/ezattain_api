import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import * as XLSX from 'xlsx';
import { Employee, EmployeeDocument } from './entities/employee.entity';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { AuthUser, AuthUserDocument } from '../auth/entities/auth-user.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Department, DepartmentDocument } from '../departments/entities/department.entity';

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(Department.name) private departmentModel: Model<DepartmentDocument>,
  ) { }

  async create(createEmployeeDto: CreateEmployeeDto, shelterId: string) {
    // shelterId is required (comes from token)
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required. Please ensure you are authenticated as a shelter user.');
    }

    // Check if shelter exists
    const shelter = await this.shelterModel.findById(shelterId);
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);
    }

    // Check if email already exists within the same shelter
    const existingEmployeeByEmail = await this.employeeModel.findOne({
      email: createEmployeeDto.email,
      shelterId: shelterId
    });
    if (existingEmployeeByEmail) {
      throw new ConflictException(`Employee with email ${createEmployeeDto.email} already exists in this shelter`);
    }

    // Check if phone already exists within the same shelter
    const existingEmployeeByPhone = await this.employeeModel.findOne({
      phone: createEmployeeDto.phone,
      shelterId: shelterId
    });
    if (existingEmployeeByPhone) {
      throw new ConflictException(`Employee with phone ${createEmployeeDto.phone} already exists in this shelter`);
    }

    // Check if email already exists in auth users (globally unique)
    const existingUser = await this.authUserModel.findOne({ email: createEmployeeDto.email });
    if (existingUser) {
      throw new ConflictException(`User with email ${createEmployeeDto.email} already exists`);
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(createEmployeeDto.password, 10);

    // Create auth user with shelterId
    const authUser = await this.authUserModel.create({
      email: createEmployeeDto.email,
      password: hashedPassword,
      role: 'staff',
      isActive: true,
      shelterId: shelterId, // Set shelterId in auth user
    });

    this.logger.log(`Auth user created for employee: ${createEmployeeDto.email}`);

    // Create employee
    const employee = await this.employeeModel.create({
      fullName: createEmployeeDto.fullName,
      email: createEmployeeDto.email,
      phone: createEmployeeDto.phone,
      department: createEmployeeDto.department,
      sex: createEmployeeDto.sex, // 0 for male, 1 for female
      shelterId: shelterId,
      status: createEmployeeDto.status || 'active',
      password: hashedPassword,
      role: 'staff',
      isActive: true,
    });

    this.logger.log(`Employee created: ${createEmployeeDto.fullName} (${createEmployeeDto.email})`);

    // Populate shelter info
    await employee.populate('shelterId', 'name code');

    // Return employee without password
    const { password, ...employeeWithoutPassword } = employee.toObject();

    return {
      message: 'Employee created successfully',
      employee: employeeWithoutPassword,
      authUser: {
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  // Get employees with optional filters:
  // - shelterId: filter by shelter
  // - departmentId: filter by department (Yunatt dept id)
  async findAll(shelterId?: string, departmentId?: string) {
    const query: any = { isDeleted: { $ne: true } }; // Exclude soft-deleted employees
    if (shelterId) {
      query.shelterId = shelterId;
    }
    if (departmentId) {
      // department field stores the department id from Yunatt as string/number
      query.department = departmentId;
    }

    const employees = await this.employeeModel
      .find(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .sort({ fullName: 1 })
      .lean()
      .exec();

    // Map department (which currently holds department ID) to department name
    return this.enrichWithDepartmentName(employees);
  }

  async findOne(id: string, shelterId?: string) {
    const query: any = { _id: id, isDeleted: { $ne: true } }; // Exclude soft-deleted employees
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .lean()
      .exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${shelterId ? ' in this shelter' : ''}`);
    }
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return enriched;
  }

  async findByShelter(shelterId: string, departmentId?: string) {
    return this.findAll(shelterId, departmentId);
  }

  async findByEmail(email: string, shelterId?: string) {
    const query: any = { email, isDeleted: { $ne: true } }; // Exclude soft-deleted employees
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .lean()
      .exec();
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return enriched;
  }

  async findByPhone(phone: string, shelterId?: string) {
    const query: any = { phone, isDeleted: { $ne: true } }; // Exclude soft-deleted employees
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .lean()
      .exec();
    const [enriched] = await this.enrichWithDepartmentName([employee]);
    return enriched;
  }

  async bulkUpload(uploadExcelDto: UploadExcelDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required for bulk upload');
    }

    // Verify shelter exists
    const shelter = await this.shelterModel.findById(shelterId);
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);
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
          // Note: shelterId comes from token parameter, not Excel or DTO
          const employeeData: CreateEmployeeDto = {
            fullName: row['Full Name'] || row['fullName'] || row['FullName'] || '',
            email: row['Email'] || row['email'] || '',
            phone: row['Phone'] || row['phone'] || row['Phone Number'] || '',
            department: row['Department'] || row['department'] || undefined,
            sex: row['Sex'] !== undefined ? parseInt(row['Sex']) : row['sex'] !== undefined ? parseInt(row['sex']) : undefined,
            // shelterId is NOT in DTO - it comes from token parameter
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

          // Check if employee already exists within the same shelter
          const existingEmployee = await this.employeeModel.findOne({
            shelterId: shelterId,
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

          // Create auth user with shelterId
          const authUser = await this.authUserModel.create({
            email: employeeData.email,
            password: hashedPassword,
            role: 'staff',
            isActive: true,
            shelterId: shelterId, // Set shelterId in auth user
          });

          // Create employee
          await this.employeeModel.create({
            fullName: employeeData.fullName,
            email: employeeData.email,
            phone: employeeData.phone,
            department: employeeData.department,
            sex: employeeData.sex,
            shelterId: shelterId, // Use shelterId from token parameter (not from employeeData)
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

  async update(id: string, updateEmployeeDto: UpdateEmployeeDto, shelterId?: string) {
    // Find employee (exclude soft-deleted)
    const query: any = { _id: id, isDeleted: { $ne: true } };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const employee = await this.employeeModel.findOne(query).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${shelterId ? ' in this shelter' : ''} or is deleted`);
    }

    // Check if email is being updated and if it already exists
    if (updateEmployeeDto.email && updateEmployeeDto.email !== employee.email) {
      const existingEmployeeByEmail = await this.employeeModel.findOne({
        email: updateEmployeeDto.email,
        _id: { $ne: id },
        ...(shelterId ? { shelterId } : {}),
      });
      if (existingEmployeeByEmail) {
        throw new ConflictException(`Employee with email ${updateEmployeeDto.email} already exists${shelterId ? ' in this shelter' : ''}`);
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
        ...(shelterId ? { shelterId } : {}),
      });
      if (existingEmployeeByPhone) {
        throw new ConflictException(`Employee with phone ${updateEmployeeDto.phone} already exists${shelterId ? ' in this shelter' : ''}`);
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

    // Enrich with shelter and department info
    const enrichedList = await this.enrichWithDepartmentName([
      await this.employeeModel
        .findById(updated._id)
        .select('-password')
        .populate('shelterId', 'name code')
        .lean()
        .exec(),
    ]);
    const employeeWithoutPassword = enrichedList[0];

    this.logger.log(`Employee updated: ${updated.fullName} (${updated.email})`);

    return {
      message: 'Employee updated successfully',
      employee: employeeWithoutPassword,
    };
  }

  async softDelete(id: string, shelterId?: string) {
    const query: any = { _id: id, isDeleted: { $ne: true } }; // Don't allow deleting already deleted employees
    if (shelterId) {
      query.shelterId = shelterId; // Shelter users can only delete their own employees
    }

    const employee = await this.employeeModel.findOne(query).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${shelterId ? ' in this shelter' : ''} or already deleted`);
    }

    // Soft delete: set isDeleted to true and isActive to false
    const updatedEmployee = await this.employeeModel
      .findByIdAndUpdate(id, { isDeleted: true, isActive: false }, { new: true })
      .select('-password')
      .populate('shelterId', 'name code')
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
      employee: enriched,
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
      deptMap.set(d.id, d.name);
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

