import { Injectable, Logger, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import * as XLSX from 'xlsx';
import { StaffUser, StaffUserDocument } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { BulkCreateUserDto } from './dto/bulk-create-user.dto';
import { AddUserDto } from './dto/add-user.dto';
import { RemoveUserDto } from './dto/remove-user.dto';
import { UploadExcelDto } from './dto/upload-excel.dto';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) { }

  // Create single user record
  async create(createUserDto: CreateUserDto): Promise<StaffUser> {
    const existing = await this.userModel.findOne({ id: createUserDto.id });
    if (existing) {
      const updated = await this.userModel.findByIdAndUpdate(existing._id, createUserDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update user record');
      }
      return updated;
    }
    return this.userModel.create(createUserDto);
  }

  // Bulk create user records
  async bulkCreate(bulkCreateDto: BulkCreateUserDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const userData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.userModel.findOne({ id: userData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.userModel.findByIdAndUpdate(existing._id, userData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.userModel.create(userData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${userData.id}: ${error.message}`);
      }
    }

    return {
      message: 'User records processed successfully',
      results,
    };
  }

  // Get all users (admin only) - optionally filtered by shelterId
  async findAll(shelterId?: string) {
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId;
    }
    // Sort by createdAt descending (newest first)
    const users = await this.userModel.find(query).sort({ createdAt: -1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Get users by shelter
  async findByShelter(shelterId: string) {
    // Sort by createdAt descending (newest first)
    const users = await this.userModel.find({ shelterId }).sort({ createdAt: -1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Get users created by an employee
  async findByEmployee(employeeId: string, shelterId: string) {
    const users = await this.userModel.find({
      createdByEmployeeId: employeeId,
      shelterId: shelterId
    }).sort({ name: 1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Get user by ID
  async findById(id: number) {
    const user = await this.userModel.findOne({ id }).lean().exec();
    if (!user) return null;
    const [enriched] = await this.enrichWithShelterName([user]);
    return enriched;
  }

  // Get users by customer ID
  async findByCustomerId(customerId: number) {
    const users = await this.userModel.find({ customerId }).sort({ name: 1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Get users by department ID
  async findByDepartmentId(departmentId: number) {
    const users = await this.userModel.find({ departmentId }).sort({ name: 1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Get users by staff number
  async findByStaffNumber(staffNumber: string) {
    const users = await this.userModel.find({ staffNumber }).sort({ name: 1 }).lean().exec();
    return this.enrichWithShelterName(users);
  }

  // Add user to external API and local database
  async addUser(addUserDto: AddUserDto, shelterId: string, employeeId?: string) {
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Check if user already exists (by id/enrollId) - check BEFORE calling external API
    const existing = await this.userModel.findOne({ id: addUserDto.enrollId });

    // Check for duplicate email within the same shelter (if email is provided)
    // Validate BEFORE calling external API to fail fast
    if (addUserDto.email) {
      const existingUserByEmail = await this.userModel.findOne({
        email: addUserDto.email,
        shelterId: shelterId,
      }).exec();
      // If found a user with same email, and it's not the current user being updated, throw error
      if (existingUserByEmail && (!existing || existingUserByEmail._id.toString() !== existing._id.toString())) {
        throw new ConflictException(`User with email ${addUserDto.email} already exists in this shelter`);
      }
    }

    // Check for duplicate phone within the same shelter (if phone is provided)
    // Validate BEFORE calling external API to fail fast
    if (addUserDto.phone) {
      const existingUserByPhone = await this.userModel.findOne({
        phone: addUserDto.phone,
        shelterId: shelterId,
      }).exec();
      // If found a user with same phone, and it's not the current user being updated, throw error
      if (existingUserByPhone && (!existing || existingUserByPhone._id.toString() !== existing._id.toString())) {
        throw new ConflictException(`User with phone ${addUserDto.phone} already exists in this shelter`);
      }
    }

    // Prepare request body for external API
    // NOTE: Do NOT include email, phone, shelterId, or createdByEmployeeId - these are ONLY for our local database
    // The external API only accepts: enrollId, staffNumber, name, departmentId, punchPwd
    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      enrollId: addUserDto.enrollId,
      staffNumber: addUserDto.staffNumber,
      name: addUserDto.name,
      departmentId: addUserDto.departmentId,
      punchPwd: addUserDto.punchPwd,
      // email and phone are NOT sent to external API - only stored in our local database
    };

    this.logger.log(`Adding user to external API: ${addUserDto.name} (${addUserDto.staffNumber})`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/addUser`);
    this.logger.log(`📤 Request body: ${JSON.stringify(requestBody, null, 2)}`);

    try {
      // Call external API
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/addUser`, requestBody)
      );

      this.logger.log(`📥 External API response: ${JSON.stringify(response.data, null, 2)}`);

      if (response.data.result !== 200) {
        const errorMsg = response.data.msg || 'Unknown error';
        const errorCode = response.data.errCode || 'N/A';
        this.logger.error(`External API error: ${errorMsg} (errCode: ${errorCode})`);
        this.logger.error(`Full response: ${JSON.stringify(response.data, null, 2)}`);
        throw new Error(`External API error: ${errorMsg} (errCode: ${errorCode})`);
      }

      this.logger.log(`User successfully added to external API: ${response.data.msg || 'Success'}`);

      // Save to local database
      // NOTE: email, phone, shelterId, and createdByEmployeeId are ONLY for our local database, NOT sent to external API
      const userData: CreateUserDto = {
        id: addUserDto.enrollId, // Use enrollId as id
        enrollId: addUserDto.enrollId.toString(),
        staffNumber: addUserDto.staffNumber,
        name: addUserDto.name,
        departmentId: addUserDto.departmentId,
        punchPwd: addUserDto.punchPwd,
        email: addUserDto.email, // Email is ONLY stored in our local database, NOT sent to external API
        phone: addUserDto.phone, // Phone is ONLY stored in our local database, NOT sent to external API
        customerId: parseInt(customerId, 10),
        shelterId: shelterId, // Only for our local database - NOT sent to external API
        createdByEmployeeId: employeeId, // Only for our local database - NOT sent to external API
      };
      if (existing) {
        // Update existing user
        const updated = await this.userModel.findByIdAndUpdate(existing._id, userData, {
          new: true,
        });
        this.logger.log(`User updated in local database: ${userData.name}`);
        return {
          message: 'User added to external API and updated in local database',
          externalApiResponse: response.data,
          localUser: updated,
        };
      } else {
        // Create new user
        const created = await this.userModel.create(userData);
        this.logger.log(`User created in local database: ${userData.name}`);
        return {
          message: 'User added to external API and saved to local database',
          externalApiResponse: response.data,
          localUser: created,
        };
      }
    } catch (error) {
      this.logger.error(`Error adding user: ${error.message}`, error.stack);
      throw error;
    }
  }

  // Remove user from external API and local database
  async removeUser(removeUserDto: RemoveUserDto) {
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Validate and parse customer ID
    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0) {
      throw new Error(`Invalid customer ID: ${customerId}. Please check YUNATT_CUSTOMER_ID configuration.`);
    }

    // Prepare request body for external API
    const requestBody = {
      apiToken,
      cusId: cusIdValue,
      enrollId: removeUserDto.enrollId,
    };

    this.logger.log(`Removing users from external API: ${removeUserDto.enrollId.join(', ')}`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/removeUser`);
    this.logger.log(`Request payload: ${JSON.stringify(requestBody)}`);
    this.logger.log(`cusId value: ${cusIdValue}, type: ${typeof cusIdValue}`);

    let externalApiSuccess = false;
    let externalApiResponse: any = null;
    let externalApiError: string | null = null;

    // Try to remove from external API first
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/removeUser`, requestBody)
      );

      if (response.data.result !== 200) {
        externalApiError = `External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`;
        this.logger.warn(externalApiError);
      } else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
        this.logger.log(`Users successfully removed from external API: ${response.data.msg || 'Success'}`);
      }
    } catch (error) {
      externalApiError = error.message || 'Failed to connect to external API';
      this.logger.warn(`External API call failed: ${externalApiError}. Will still remove from local database.`);
    }

    // Always remove from local database regardless of external API result
    const removedUsers: number[] = [];
    const notFoundUsers: number[] = [];

    for (const enrollId of removeUserDto.enrollId) {
      try {
        // Find user by enrollId (convert to string for comparison)
        const user = await this.userModel.findOne({
          $or: [
            { enrollId: enrollId.toString() },
            { id: enrollId }
          ]
        });

        if (user) {
          await this.userModel.findByIdAndDelete(user._id);
          removedUsers.push(enrollId);
          this.logger.log(`User removed from local database: enrollId ${enrollId}`);
        } else {
          notFoundUsers.push(enrollId);
          this.logger.warn(`User not found in local database: enrollId ${enrollId}`);
        }
      } catch (error) {
        this.logger.error(`Error removing user ${enrollId} from local database: ${error.message}`);
        notFoundUsers.push(enrollId);
      }
    }

    // Return result with status of both operations
    const result: any = {
      message: externalApiSuccess
        ? 'Users removed from external API and local database'
        : 'Users removed from local database (external API failed)',
      localDatabase: {
        removed: removedUsers,
        notFound: notFoundUsers,
        totalRequested: removeUserDto.enrollId.length,
        totalRemoved: removedUsers.length,
        totalNotFound: notFoundUsers.length,
      },
    };

    if (externalApiSuccess) {
      result.externalApiResponse = externalApiResponse;
    } else {
      result.externalApiError = externalApiError;
    }

    // If external API failed but we removed from local DB, still return success
    // If external API failed and we couldn't remove from local DB, throw error
    if (!externalApiSuccess && removedUsers.length === 0) {
      throw new Error(`Failed to remove users: External API error - ${externalApiError}`);
    }

    return result;
  }

  async bulkUpload(uploadExcelDto: UploadExcelDto, shelterId: string, employeeId?: string) {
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
          // Map Excel columns to AddUserDto fields (only 5 fields)
          // User-friendly Excel headers: Enroll ID, Staff Number, Name, Department ID, Punch Password
          const enrollId = this.getFieldValue(row, ['Enroll ID', 'enrollId', 'EnrollId', 'enroll ID', 'EnrollId']);
          const staffNumber = this.getFieldValue(row, ['Staff Number', 'staffNumber', 'StaffNumber', 'staff Number', 'StaffNumber']);
          const name = this.getFieldValue(row, ['Name', 'name', 'Full Name', 'fullName', 'FullName']);
          const departmentId = this.getFieldValue(row, ['Department ID', 'departmentId', 'DepartmentId', 'department ID', 'DepartmentId']);
          const punchPwd = this.getFieldValue(row, ['Punch Password', 'punchPwd', 'PunchPwd', 'punch Pwd', 'Punch Pwd']);

          // Validate required fields
          if (!enrollId || !staffNumber || !name || !departmentId || !punchPwd) {
            results.errors.push(`Row ${rowNumber}: Missing required fields. Required: enrollId, staffNumber, name, departmentId, punchPwd`);
            results.skipped++;
            continue;
          }

          // Validate enrollId and departmentId are numbers
          const enrollIdNum = parseInt(enrollId, 10);
          const departmentIdNum = parseInt(departmentId, 10);

          if (isNaN(enrollIdNum)) {
            results.errors.push(`Row ${rowNumber}: enrollId must be a number`);
            results.skipped++;
            continue;
          }

          if (isNaN(departmentIdNum)) {
            results.errors.push(`Row ${rowNumber}: departmentId must be a number`);
            results.skipped++;
            continue;
          }

          // Create AddUserDto and call addUser method
          const addUserDto: AddUserDto = {
            enrollId: enrollIdNum,
            staffNumber: staffNumber,
            name: name,
            departmentId: departmentIdNum,
            punchPwd: punchPwd,
          };

          // Call addUser which adds to both external API and local DB
          await this.addUser(addUserDto, shelterId, employeeId);
          results.created++;
          this.logger.log(`User created via bulk upload: ${name} (enrollId: ${enrollIdNum})`);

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

  private getFieldValue(row: any, possibleKeys: string[]): string | undefined {
    for (const key of possibleKeys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
        return String(row[key]).trim();
      }
    }
    return undefined;
  }

  // Helper: Enrich user objects with shelterName
  private async enrichWithShelterName(users: Array<any>): Promise<Array<any>> {
    if (!users || users.length === 0) return [];

    // Collect unique shelterIds
    const shelterIds = [...new Set(users.map(u => u.shelterId).filter((id): id is string => !!id))];

    if (shelterIds.length === 0) {
      // No shelterIds, just return users with shelterName null
      return users.map(u => ({
        ...u,
        shelterName: null,
      }));
    }

    // Convert all shelterIds to ObjectIds for querying (handle both string and ObjectId formats)
    const objectIds = shelterIds
      .filter(id => Types.ObjectId.isValid(id))
      .map(id => new Types.ObjectId(id));

    // Fetch shelters by ObjectId
    const shelters = await this.shelterModel
      .find({ _id: { $in: objectIds } })
      .select('_id name')
      .lean()
      .exec();

    // Create map of shelterId (as string) -> shelterName
    const shelterMap = new Map<string, string>();
    shelters.forEach(shelter => {
      const shelterIdStr = shelter._id.toString();
      shelterMap.set(shelterIdStr, shelter.name);
    });

    // Enrich users with shelterName
    return users.map(user => {
      if (!user.shelterId) {
        return { ...user, shelterName: null };
      }
      
      // Convert user's shelterId to string for matching
      let userShelterIdStr: string;
      if (typeof user.shelterId === 'string') {
        userShelterIdStr = user.shelterId;
      } else if (user.shelterId && typeof user.shelterId.toString === 'function') {
        userShelterIdStr = user.shelterId.toString();
      } else {
        userShelterIdStr = String(user.shelterId);
      }
      
      // Try to find shelter name
      let shelterName = shelterMap.get(userShelterIdStr);
      
      // If not found and it's a valid ObjectId, try converting to ObjectId and matching
      if (!shelterName && Types.ObjectId.isValid(userShelterIdStr)) {
        const objectId = new Types.ObjectId(userShelterIdStr);
        shelterName = shelterMap.get(objectId.toString());
      }
      
      return {
        ...user,
        shelterName: shelterName || null,
      };
    });
  }
}

