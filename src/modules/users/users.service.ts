import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { StaffUser, StaffUserDocument } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { BulkCreateUserDto } from './dto/bulk-create-user.dto';
import { AddUserDto } from './dto/add-user.dto';
import { RemoveUserDto } from './dto/remove-user.dto';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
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

  // Get all users
  async findAll() {
    return this.userModel.find().sort({ name: 1 }).exec();
  }

  // Get user by ID
  async findById(id: number) {
    return this.userModel.findOne({ id }).exec();
  }

  // Get users by customer ID
  async findByCustomerId(customerId: number) {
    return this.userModel.find({ customerId }).sort({ name: 1 }).exec();
  }

  // Get users by department ID
  async findByDepartmentId(departmentId: number) {
    return this.userModel.find({ departmentId }).sort({ name: 1 }).exec();
  }

  // Get users by staff number
  async findByStaffNumber(staffNumber: string) {
    return this.userModel.find({ staffNumber }).sort({ name: 1 }).exec();
  }

  // Add user to external API and local database
  async addUser(addUserDto: AddUserDto) {
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Prepare request body for external API
    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      enrollId: addUserDto.enrollId,
      staffNumber: addUserDto.staffNumber,
      name: addUserDto.name,
      departmentId: addUserDto.departmentId,
      punchPwd: addUserDto.punchPwd,
    };

    this.logger.log(`Adding user to external API: ${addUserDto.name} (${addUserDto.staffNumber})`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/addUser`);

    try {
      // Call external API
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/addUser`, requestBody)
      );

      if (response.data.result !== 200) {
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
      }

      this.logger.log(`User successfully added to external API: ${response.data.msg || 'Success'}`);

      // Save to local database
      const userData: CreateUserDto = {
        id: addUserDto.enrollId, // Use enrollId as id
        enrollId: addUserDto.enrollId.toString(),
        staffNumber: addUserDto.staffNumber,
        name: addUserDto.name,
        departmentId: addUserDto.departmentId,
        punchPwd: addUserDto.punchPwd,
        customerId: parseInt(customerId, 10),
      };

      // Check if user already exists
      const existing = await this.userModel.findOne({ id: userData.id });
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

    // Prepare request body for external API
    const requestBody = {
      apiToken,
      enrollId: removeUserDto.enrollId,
    };

    this.logger.log(`Removing users from external API: ${removeUserDto.enrollId.join(', ')}`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/removeUser`);

    try {
      // Call external API to remove users
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/removeUser`, requestBody)
      );

      if (response.data.result !== 200) {
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
      }

      this.logger.log(`Users successfully removed from external API: ${response.data.msg || 'Success'}`);

      // Remove from local database
      const removedUsers: number[] = [];
      const notFoundUsers: number[] = [];

      for (const enrollId of removeUserDto.enrollId) {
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
      }

      return {
        message: 'Users removed from external API and local database',
        externalApiResponse: response.data,
        localDatabase: {
          removed: removedUsers,
          notFound: notFoundUsers,
          totalRequested: removeUserDto.enrollId.length,
          totalRemoved: removedUsers.length,
          totalNotFound: notFoundUsers.length,
        },
      };
    } catch (error) {
      this.logger.error(`Error removing users: ${error.message}`, error.stack);
      throw error;
    }
  }
}

