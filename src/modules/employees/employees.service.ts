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

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(AuthUser.name) private authUserModel: Model<AuthUserDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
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

  async findAll() {
    const employees = await this.employeeModel
      .find()
      .select('-password')
      .populate('shelterId', 'name code')
      .sort({ fullName: 1 })
      .exec();
    return employees;
  }

  async findOne(id: string, shelterId?: string) {
    const query: any = { _id: id };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    
    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${shelterId ? ' in this shelter' : ''}`);
    }
    return employee;
  }

  async findByShelter(shelterId: string) {
    const employees = await this.employeeModel
      .find({ shelterId })
      .select('-password')
      .populate('shelterId', 'name code')
      .sort({ fullName: 1 })
      .exec();
    return employees;
  }

  async findByEmail(email: string, shelterId?: string) {
    const query: any = { email };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    
    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .exec();
    return employee;
  }

  async findByPhone(phone: string, shelterId?: string) {
    const query: any = { phone };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    
    const employee = await this.employeeModel
      .findOne(query)
      .select('-password')
      .populate('shelterId', 'name code')
      .exec();
    return employee;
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
    // Find employee
    const query: any = { _id: id };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }

    const employee = await this.employeeModel.findOne(query).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${id} not found${shelterId ? ' in this shelter' : ''}`);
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
    ).exec();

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

    // Populate shelter info
    await updated.populate('shelterId', 'name code');

    // Return employee without password
    const { password, ...employeeWithoutPassword } = updated.toObject();

    this.logger.log(`Employee updated: ${updated.fullName} (${updated.email})`);

    return {
      message: 'Employee updated successfully',
      employee: employeeWithoutPassword,
    };
  }
}

