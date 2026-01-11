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
import { UpdateUserDto } from './dto/update-user.dto';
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
    // Log the received data for debugging
    this.logger.log(`Received removeUser request: ${JSON.stringify(removeUserDto)}`);
    this.logger.log(`enrollId type: ${typeof removeUserDto.enrollId}, isArray: ${Array.isArray(removeUserDto.enrollId)}, length: ${removeUserDto.enrollId?.length}`);

    // Validate that enrollId array is provided and not empty
    if (!removeUserDto.enrollId || !Array.isArray(removeUserDto.enrollId) || removeUserDto.enrollId.length === 0) {
      this.logger.error(`Invalid enrollId: ${JSON.stringify(removeUserDto.enrollId)}`);
      throw new BadRequestException('enrollId array is required and must not be empty');
    }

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
    } catch (error: any) {
      externalApiError = error.message || 'Failed to connect to external API';
      this.logger.warn(`External API call failed: ${externalApiError}. Will still remove from local database.`);
    }

    // Always remove from local database regardless of external API result
    const removedUsers: number[] = [];
    const notFoundUsers: number[] = [];

    for (const enrollId of removeUserDto.enrollId) {
      try {
        // Find user by enrollId (try multiple formats) or by id
        const enrollIdStr = enrollId.toString();
        const enrollIdNum = typeof enrollId === 'number' ? enrollId : parseInt(enrollIdStr, 10);

        this.logger.log(`🔍 Searching for user in staff_users collection with enrollId: "${enrollIdStr}" or id: ${enrollIdNum}`);

        // First, let's check what users exist with this enrollId or id
        const allMatches = await this.userModel.find({
          $or: [
            { enrollId: enrollIdStr },
            { enrollId: enrollIdNum.toString() },
            { enrollId: enrollIdNum },
            { id: enrollIdNum },
            { id: parseInt(enrollIdStr, 10) }
          ]
        } as any).lean();

        this.logger.log(`📊 Found ${allMatches.length} matching user(s) in staff_users: ${JSON.stringify(allMatches.map(u => ({ id: u.id, enrollId: u.enrollId, name: u.name, _id: u._id })))}`);

        // Try to find user by enrollId (as string) or by id (as number)
        // Also try with different string/number combinations
        const user = await this.userModel.findOne({
          $or: [
            { enrollId: enrollIdStr },
            { enrollId: enrollIdNum.toString() },
            { enrollId: enrollIdNum },
            { id: enrollIdNum },
            { id: parseInt(enrollIdStr, 10) }
          ]
        } as any);

        if (user) {
          this.logger.log(`✅ Found user in staff_users collection: id=${user.id}, enrollId="${user.enrollId}", name="${user.name}", mongoId=${user._id}`);

          const userId = user._id;

          // Delete the user using deleteOne for more reliable deletion
          const deleteResult = await this.userModel.deleteOne({ _id: userId });

          this.logger.log(`🗑️ Delete operation result: deletedCount=${deleteResult.deletedCount}, acknowledged=${deleteResult.acknowledged}`);

          if (deleteResult.deletedCount > 0) {
            // Verify deletion by checking if user still exists
            const verifyDeleted = await this.userModel.findById(userId);
            if (!verifyDeleted) {
              removedUsers.push(enrollId);
              this.logger.log(`✅ User successfully deleted from staff_users table: enrollId ${enrollId}, user id: ${user.id}, mongoId: ${userId}`);
            } else {
              notFoundUsers.push(enrollId);
              this.logger.error(`❌ User deletion verification failed - user still exists in staff_users: enrollId ${enrollId}, mongoId: ${userId}`);
            }
          } else {
            notFoundUsers.push(enrollId);
            this.logger.error(`❌ User deletion failed - deleteCount is 0: enrollId ${enrollId}, mongoId: ${userId}`);
          }
        } else {
          // Try to find all users with similar enrollId to help debug
          const similarUsers = await this.userModel.find({
            $or: [
              { enrollId: { $regex: enrollIdStr, $options: 'i' } },
              { id: { $gte: enrollIdNum - 1, $lte: enrollIdNum + 1 } }
            ]
          }).limit(5).lean();

          if (similarUsers.length > 0) {
            this.logger.warn(`⚠️ User not found with exact match. Found similar users: ${JSON.stringify(similarUsers.map(u => ({ id: u.id, enrollId: u.enrollId, name: u.name })))}`);
          }

          notFoundUsers.push(enrollId);
          this.logger.warn(`❌ User not found in local database: enrollId ${enrollId}`);
        }
      } catch (error: any) {
        this.logger.error(`❌ Error removing user ${enrollId} from local database: ${error.message}`, error.stack);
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

  // Update user in external API and local database
  async updateUser(updateUserDto: UpdateUserDto) {
    this.logger.log(`Received updateUser request: ${JSON.stringify(updateUserDto)}`);

    // Validate that enrollId is provided
    if (!updateUserDto.enrollId) {
      throw new BadRequestException('enrollId is required');
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Validate and parse customer ID
    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0) {
      throw new Error(`Invalid customer ID: ${customerId}. Please check YUNATT_CUSTOMER_ID configuration.`);
    }

    // Find user in local database first
    const enrollIdStr = updateUserDto.enrollId.toString();
    const enrollIdNum = typeof updateUserDto.enrollId === 'number' ? updateUserDto.enrollId : parseInt(enrollIdStr, 10);

    this.logger.log(`🔍 Searching for user in staff_users collection with enrollId: "${enrollIdStr}" or id: ${enrollIdNum}`);

    const existingUser = await this.userModel.findOne({
      $or: [
        { enrollId: enrollIdStr },
        { enrollId: enrollIdNum.toString() },
        { enrollId: enrollIdNum },
        { id: enrollIdNum },
        { id: parseInt(enrollIdStr, 10) }
      ]
    } as any);

    if (!existingUser) {
      throw new BadRequestException(`User with enrollId ${updateUserDto.enrollId} not found in local database`);
    }

    this.logger.log(`✅ Found user in staff_users: id=${existingUser.id}, enrollId="${existingUser.enrollId}", name="${existingUser.name}"`);

    // Prepare request body for external API
    // Only include fields that are provided and should be sent to external API
    const requestBody: any = {
      apiToken,
      cusId: cusIdValue,
      enrollId: updateUserDto.enrollId,
    };

    // Add optional fields if provided
    if (updateUserDto.staffNumber !== undefined) {
      requestBody.staffNumber = updateUserDto.staffNumber;
    }
    if (updateUserDto.name !== undefined) {
      requestBody.name = updateUserDto.name;
    }
    if (updateUserDto.departmentId !== undefined) {
      requestBody.departmentId = updateUserDto.departmentId;
    }
    if (updateUserDto.punchPwd !== undefined) {
      requestBody.punchPwd = updateUserDto.punchPwd;
    }

    this.logger.log(`Updating user in external API: enrollId ${updateUserDto.enrollId}`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/updateUser`);
    this.logger.log(`📤 Request payload: ${JSON.stringify(requestBody)}`);

    let externalApiSuccess = false;
    let externalApiResponse: any = null;
    let externalApiError: string | null = null;

    // Try to update in external API first
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/updateUser`, requestBody)
      );

      if (response.data.result !== 200) {
        externalApiError = `External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`;
        this.logger.warn(externalApiError);
      } else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
        this.logger.log(`✅ User successfully updated in external API: ${response.data.msg || 'Success'}`);
      }
    } catch (error: any) {
      externalApiError = error.message || 'Failed to connect to external API';
      this.logger.warn(`⚠️ External API call failed: ${externalApiError}. Will still update in local database.`);
    }

    // Always update in local database regardless of external API result
    // Prepare update data for local database
    const updateData: any = {};

    // Fields that can be updated in both external API and local DB
    if (updateUserDto.staffNumber !== undefined) updateData.staffNumber = updateUserDto.staffNumber;
    if (updateUserDto.name !== undefined) updateData.name = updateUserDto.name;
    if (updateUserDto.departmentId !== undefined) updateData.departmentId = updateUserDto.departmentId;
    if (updateUserDto.punchPwd !== undefined) updateData.punchPwd = updateUserDto.punchPwd;

    // Fields that are ONLY for local database (not sent to external API)
    if (updateUserDto.email !== undefined) updateData.email = updateUserDto.email;
    if (updateUserDto.phone !== undefined) updateData.phone = updateUserDto.phone;
    if (updateUserDto.idNumber !== undefined) updateData.idNumber = updateUserDto.idNumber;
    if (updateUserDto.mobile !== undefined) updateData.mobile = updateUserDto.mobile;
    if (updateUserDto.sex !== undefined) updateData.sex = updateUserDto.sex;
    if (updateUserDto.address !== undefined) updateData.address = updateUserDto.address;
    if (updateUserDto.gender !== undefined) {
      // Store gender as sex field (convert "Male"/"Female" to "0"/"1" or keep as is)
      updateData.sex = updateUserDto.gender === 'Male' ? '0' : updateUserDto.gender === 'Female' ? '1' : updateUserDto.gender;
    }
    if (updateUserDto.shelterId !== undefined) {
      // Validate that the new shelter exists
      const newShelter = await this.shelterModel.findById(updateUserDto.shelterId).exec();
      if (!newShelter) {
        throw new BadRequestException(`Shelter with ID ${updateUserDto.shelterId} not found`);
      }
      updateData.shelterId = updateUserDto.shelterId;
    }

    let localUpdateSuccess = false;
    let updatedUser: any = null;

    try {
      // Update user in local database
      updatedUser = await this.userModel.findByIdAndUpdate(
        existingUser._id,
        updateData,
        { new: true }
      );

      if (updatedUser) {
        localUpdateSuccess = true;
        this.logger.log(`✅ User successfully updated in local database (staff_users): enrollId ${updateUserDto.enrollId}`);
      } else {
        this.logger.error(`❌ User update failed in local database: enrollId ${updateUserDto.enrollId}`);
      }
    } catch (error: any) {
      this.logger.error(`❌ Error updating user in local database: ${error.message}`, error.stack);
    }

    // Return result with status of both operations
    const result: any = {
      message: externalApiSuccess && localUpdateSuccess
        ? 'User updated in external API and local database'
        : externalApiSuccess
          ? 'User updated in external API (local update failed)'
          : localUpdateSuccess
            ? 'User updated in local database (external API failed)'
            : 'User update failed in both external API and local database',
      localDatabase: {
        updated: localUpdateSuccess,
        user: updatedUser ? {
          id: updatedUser.id,
          enrollId: updatedUser.enrollId,
          name: updatedUser.name,
          staffNumber: updatedUser.staffNumber,
        } : null,
      },
    };

    if (externalApiSuccess) {
      result.externalApiResponse = externalApiResponse;
    } else {
      result.externalApiError = externalApiError;
    }

    // If both operations failed, throw error
    if (!externalApiSuccess && !localUpdateSuccess) {
      throw new Error(`Failed to update user: External API error - ${externalApiError}, Local DB error - Update failed`);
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

    // Collect unique shelterIds (handle both string and ObjectId formats)
    const shelterIds = [...new Set(
      users
        .map(u => {
          if (!u.shelterId) return null;
          // Convert to string for consistent handling
          if (typeof u.shelterId === 'string') return u.shelterId;
          if (u.shelterId && typeof u.shelterId.toString === 'function') return u.shelterId.toString();
          return String(u.shelterId);
        })
        .filter((id): id is string => !!id)
    )];

    if (shelterIds.length === 0) {
      // No shelterIds, just return users with shelterName null
      return users.map(u => ({
        ...u,
        shelterName: null,
      }));
    }

    // Convert valid ObjectIds for querying
    const objectIds = shelterIds
      .filter(id => Types.ObjectId.isValid(id))
      .map(id => new Types.ObjectId(id));

    // Fetch shelters by ObjectId
    const shelters = await this.shelterModel
      .find({ _id: { $in: objectIds } })
      .select('_id name')
      .lean()
      .exec();

    this.logger.debug(`Found ${shelters.length} shelters for ${shelterIds.length} unique shelterIds`);

    // Create map of shelterId (in multiple formats) -> shelterName
    const shelterMap = new Map<string, string>();
    shelters.forEach(shelter => {
      const shelterIdStr = shelter._id.toString();
      // Store in multiple formats for matching
      shelterMap.set(shelterIdStr, shelter.name);
      shelterMap.set(shelter._id.toString(), shelter.name);
      // Also try with the ObjectId itself
      if (shelter._id instanceof Types.ObjectId) {
        shelterMap.set(shelter._id.toHexString(), shelter.name);
      }
    });

    // Enrich users with shelterName
    // Use Promise.all to handle async lookups for users not found in batch
    const enrichedUsers = await Promise.all(
      users.map(async (user) => {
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

        // Try to find shelter name from map
        let shelterName = shelterMap.get(userShelterIdStr);

        // If not found and it's a valid ObjectId, try different formats
        if (!shelterName && Types.ObjectId.isValid(userShelterIdStr)) {
          try {
            const objectId = new Types.ObjectId(userShelterIdStr);
            // Try different string formats
            shelterName = shelterMap.get(objectId.toString()) ||
              shelterMap.get(objectId.toHexString()) ||
              shelterMap.get(objectId.toJSON());
          } catch (e) {
            // Invalid ObjectId format, continue
          }
        }

        // If still not found, try individual query (fallback)
        if (!shelterName && Types.ObjectId.isValid(userShelterIdStr)) {
          try {
            const shelter = await this.shelterModel
              .findById(userShelterIdStr)
              .select('name')
              .lean()
              .exec();

            if (shelter) {
              shelterName = shelter.name;
              // Cache it in the map for future use
              shelterMap.set(userShelterIdStr, shelter.name);
            } else {
              this.logger.warn(`Shelter not found for shelterId: ${userShelterIdStr} (user: ${user.name || user.id})`);
            }
          } catch (error) {
            this.logger.warn(`Error looking up shelter for shelterId: ${userShelterIdStr} - ${error.message}`);
          }
        }

        return {
          ...user,
          shelterName: shelterName || null,
        };
      })
    );

    return enrichedUsers;
  }
}

