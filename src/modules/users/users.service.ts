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
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { CheckInCheckOut, CheckInCheckOutDocument } from '../check-in-check-out/entities/check-in-check-out.entity';
import { Client, ClientDocument } from '../clients/entities/client.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(CheckInCheckOut.name) private checkInCheckOutModel: Model<CheckInCheckOutDocument>,
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) { }

  // Check rate limit before calling live server API
  private async checkRateLimit(module: string, shelterId?: string): Promise<void> {
    const query: any = { module };
    if (shelterId) {
      query.shelterId = new Types.ObjectId(shelterId);
    }

    const lastLog = await this.apiSyncLogModel
      .findOne(query)
      .sort({ createdAt: -1 })
      .lean()
      .exec() as any;

    if (lastLog) {
      const lastCallTime = new Date(lastLog.createdAt).getTime();
      const currentTime = Date.now();
      const timeDiff = currentTime - lastCallTime;

      if (timeDiff < this.RATE_LIMIT_MS) {
        const remainingSeconds = Math.ceil((this.RATE_LIMIT_MS - timeDiff) / 1000);
        throw new BadRequestException({
          message: `Previous request in queue, please wait ${Math.ceil(remainingSeconds / 60)} min`,
          error: 'Rate Limit',
          lastCallAt: lastLog.createdAt,
          nextAllowedAt: new Date(lastCallTime + this.RATE_LIMIT_MS),
          remainingSeconds,
          module,
        });
      }
    }
  }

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

  // Get all users (admin only) - optionally filtered by shelterId, clientId, mobile, roomNumber, search
  async findAll(shelterId?: string, clientId?: string, mobile?: string, roomNumber?: string, search?: string, page: number = 1, limit: number = 50) {
    const query: any = {};
    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        query.shelterId = { $in: [shelterId, new Types.ObjectId(shelterId)] };
      } else {
        query.shelterId = shelterId;
      }
    }

    // Filter by clientId - find client and get enrollId
    // clientId can be: MongoDB ObjectId (client _id) OR enrollId (number)
    let enrollIdFilter: number | string | undefined;
    if (clientId) {
      // First, try to find client by ObjectId if it's a valid ObjectId
      if (Types.ObjectId.isValid(clientId)) {
        const client = await this.clientModel.findById(clientId).lean().exec();
        if (client) {
          // Try to find user by matching client email/phone with user email/phone
          const userByEmail = await this.userModel.findOne({ email: client.email }).lean().exec();
          const userByPhone = await this.userModel.findOne({ phone: client.phone }).lean().exec();
          const matchingUser = userByEmail || userByPhone;
          if (matchingUser) {
            enrollIdFilter = matchingUser.enrollId || matchingUser.id;
          }
        }
      } else {
        // If not a valid ObjectId, treat it as enrollId directly
        const clientIdNum = parseInt(clientId, 10);
        if (!isNaN(clientIdNum)) {
          enrollIdFilter = clientIdNum;
        }
      }
    }

    // Filter by mobile number
    if (mobile) {
      const mobileConditions = [
        { phone: { $regex: mobile, $options: 'i' } },
        { mobile: { $regex: mobile, $options: 'i' } },
      ];
      if (query.$or) {
        // Combine with existing $or conditions
        query.$and = [
          { $or: query.$or },
          { $or: mobileConditions },
        ];
        delete query.$or;
      } else {
        query.$or = mobileConditions;
      }
    }

    // Search parameter - searches across Client ID, Client Name, Mobile Number, Email, Room Number
    if (search) {
      const searchTrimmed = search.trim();
      const searchConditions: any[] = [];

      // Search by Client Name (name field)
      searchConditions.push({ name: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Mobile Number (phone, mobile fields)
      searchConditions.push({ phone: { $regex: searchTrimmed, $options: 'i' } });
      searchConditions.push({ mobile: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Email
      searchConditions.push({ email: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Client ID (enrollId or id) - try to parse as number first
      const searchAsNumber = parseInt(searchTrimmed, 10);
      if (!isNaN(searchAsNumber)) {
        searchConditions.push({ enrollId: searchAsNumber });
        searchConditions.push({ id: searchAsNumber });
      } else {
        // For non-numeric search, only use regex on enrollId (if it's stored as string)
        // Don't use regex on id field as it's a number and will cause cast errors
        searchConditions.push({ enrollId: { $regex: searchTrimmed, $options: 'i' } });
      }

      // Search by Room Number - find rooms matching the search term and get enrollIds from beds
      const roomQuery: any = { roomNumber: { $regex: searchTrimmed, $options: 'i' } };
      if (shelterId) {
        roomQuery.shelterId = shelterId;
      }
      const matchingRooms = await this.roomModel.find(roomQuery).lean().exec();

      const enrollIdsFromRooms: (number | string)[] = [];
      matchingRooms.forEach(room => {
        room.beds?.forEach((bed: any) => {
          if (bed.assignedUserId) {
            const enrollId = typeof bed.assignedUserId === 'string'
              ? parseInt(bed.assignedUserId, 10)
              : bed.assignedUserId;
            if (!isNaN(enrollId as number)) {
              enrollIdsFromRooms.push(enrollId as number);
              enrollIdsFromRooms.push(bed.assignedUserId);
            }
          }
        });
      });

      // Add enrollIds from rooms to search conditions
      if (enrollIdsFromRooms.length > 0) {
        const uniqueEnrollIds = [...new Set(enrollIdsFromRooms)];
        searchConditions.push({ enrollId: { $in: uniqueEnrollIds } });
        searchConditions.push({ id: { $in: uniqueEnrollIds } });
      }

      if (query.$or || query.$and) {
        // Combine with existing conditions
        if (query.$and) {
          query.$and.push({ $or: searchConditions });
        } else {
          query.$and = [
            { $or: query.$or },
            { $or: searchConditions },
          ];
          delete query.$or;
        }
      } else {
        query.$or = searchConditions;
      }
    }

    // Sort by createdAt descending (newest first)
    // Apply pagination
    const skip = (page - 1) * limit;
    const total = await this.userModel.countDocuments(query).exec();
    let users = await this.userModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec();

    // Filter by enrollId if clientId was provided
    if (enrollIdFilter) {
      const enrollIdNum = typeof enrollIdFilter === 'string' ? parseInt(enrollIdFilter, 10) : enrollIdFilter;
      users = users.filter(u => {
        const userEnrollId = u.enrollId || u.id;
        const userEnrollIdNum = typeof userEnrollId === 'string' ? parseInt(userEnrollId, 10) : userEnrollId;
        return userEnrollIdNum === enrollIdNum || userEnrollId === enrollIdFilter || userEnrollId === enrollIdFilter.toString();
      });
    }

    // Enrich with bed information
    users = await this.enrichWithBedInfo(users, roomNumber);

    const data = await this.enrichWithShelterName(users);
    return {
      statusCode: 200,
      message: 'Success',
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get users by shelter - with filtering
  async findByShelter(shelterId: string, clientId?: string, mobile?: string, roomNumber?: string, search?: string, page: number = 1, limit: number = 50) {
    const query: any = {};
    if (Types.ObjectId.isValid(shelterId)) {
      query.shelterId = { $in: [shelterId, new Types.ObjectId(shelterId)] };
    } else {
      query.shelterId = shelterId;
    }

    // Filter by clientId - find client and get enrollId
    // clientId can be: MongoDB ObjectId (client _id) OR enrollId (number)
    let enrollIdFilter: number | string | undefined;
    if (clientId) {
      // First, try to find client by ObjectId if it's a valid ObjectId
      if (Types.ObjectId.isValid(clientId)) {
        const clientQuery: any = { _id: new Types.ObjectId(clientId), shelterId };
        const client = await this.clientModel.findOne(clientQuery).lean().exec();
        if (client) {
          // Try to find user by matching client email/phone with user email/phone
          const userByEmail = await this.userModel.findOne({ email: client.email, shelterId }).lean().exec();
          const userByPhone = await this.userModel.findOne({ phone: client.phone, shelterId }).lean().exec();
          const matchingUser = userByEmail || userByPhone;
          if (matchingUser) {
            enrollIdFilter = matchingUser.enrollId || matchingUser.id;
          }
        }
      } else {
        // If not a valid ObjectId, treat it as enrollId directly
        const clientIdNum = parseInt(clientId, 10);
        if (!isNaN(clientIdNum)) {
          enrollIdFilter = clientIdNum;
        }
      }
    }

    // Filter by mobile number
    if (mobile) {
      const mobileConditions = [
        { phone: { $regex: mobile, $options: 'i' } },
        { mobile: { $regex: mobile, $options: 'i' } },
      ];
      if (query.$or) {
        // Combine with existing $or conditions
        query.$and = [
          { $or: query.$or },
          { $or: mobileConditions },
        ];
        delete query.$or;
      } else {
        query.$or = mobileConditions;
      }
    }

    // Search parameter - searches across Client ID, Client Name, Mobile Number, Email, Room Number
    if (search) {
      const searchTrimmed = search.trim();
      const searchConditions: any[] = [];

      // Search by Client Name (name field)
      searchConditions.push({ name: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Mobile Number (phone, mobile fields)
      searchConditions.push({ phone: { $regex: searchTrimmed, $options: 'i' } });
      searchConditions.push({ mobile: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Email
      searchConditions.push({ email: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Client ID (enrollId or id) - try to parse as number first
      const searchAsNumber = parseInt(searchTrimmed, 10);
      if (!isNaN(searchAsNumber)) {
        searchConditions.push({ enrollId: searchAsNumber });
        searchConditions.push({ id: searchAsNumber });
      } else {
        // For non-numeric search, only use regex on enrollId (if it's stored as string)
        // Don't use regex on id field as it's a number and will cause cast errors
        searchConditions.push({ enrollId: { $regex: searchTrimmed, $options: 'i' } });
      }

      // Search by Room Number - find rooms matching the search term and get enrollIds from beds
      const roomQuery: any = { roomNumber: { $regex: searchTrimmed, $options: 'i' }, shelterId };
      const matchingRooms = await this.roomModel.find(roomQuery).lean().exec();

      const enrollIdsFromRooms: (number | string)[] = [];
      matchingRooms.forEach(room => {
        room.beds?.forEach((bed: any) => {
          if (bed.assignedUserId) {
            const enrollId = typeof bed.assignedUserId === 'string'
              ? parseInt(bed.assignedUserId, 10)
              : bed.assignedUserId;
            if (!isNaN(enrollId as number)) {
              enrollIdsFromRooms.push(enrollId as number);
              enrollIdsFromRooms.push(bed.assignedUserId);
            }
          }
        });
      });

      // Add enrollIds from rooms to search conditions
      if (enrollIdsFromRooms.length > 0) {
        const uniqueEnrollIds = [...new Set(enrollIdsFromRooms)];
        searchConditions.push({ enrollId: { $in: uniqueEnrollIds } });
        searchConditions.push({ id: { $in: uniqueEnrollIds } });
      }

      if (query.$or || query.$and) {
        // Combine with existing conditions
        if (query.$and) {
          query.$and.push({ $or: searchConditions });
        } else {
          query.$and = [
            { $or: query.$or },
            { $or: searchConditions },
          ];
          delete query.$or;
        }
      } else {
        query.$or = searchConditions;
      }
    }

    // Sort by createdAt descending (newest first)
    // Apply pagination
    const skip = (page - 1) * limit;
    const total = await this.userModel.countDocuments(query).exec();
    let users = await this.userModel.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean().exec();

    // Filter by enrollId if clientId was provided
    if (enrollIdFilter) {
      const enrollIdNum = typeof enrollIdFilter === 'string' ? parseInt(enrollIdFilter, 10) : enrollIdFilter;
      users = users.filter(u => {
        const userEnrollId = u.enrollId || u.id;
        const userEnrollIdNum = typeof userEnrollId === 'string' ? parseInt(userEnrollId, 10) : userEnrollId;
        return userEnrollIdNum === enrollIdNum || userEnrollId === enrollIdFilter || userEnrollId === enrollIdFilter.toString();
      });
    }

    // Enrich with bed information
    users = await this.enrichWithBedInfo(users, roomNumber);

    const data = await this.enrichWithShelterName(users);
    return {
      statusCode: 200,
      message: 'Success',
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // Get users created by an employee - with filtering
  async findByEmployee(employeeId: string, shelterId: string, clientId?: string, mobile?: string, roomNumber?: string, search?: string, page: number = 1, limit: number = 50) {
    const query: any = {
      createdByEmployeeId: employeeId
    };

    if (Types.ObjectId.isValid(shelterId)) {
      query.shelterId = { $in: [shelterId, new Types.ObjectId(shelterId)] };
    } else {
      query.shelterId = shelterId;
    }

    // Filter by clientId - find client and get enrollId
    // clientId can be: MongoDB ObjectId (client _id) OR enrollId (number)
    let enrollIdFilter: number | string | undefined;
    if (clientId) {
      // First, try to find client by ObjectId if it's a valid ObjectId
      if (Types.ObjectId.isValid(clientId)) {
        const clientQuery: any = { _id: new Types.ObjectId(clientId), shelterId };
        const client = await this.clientModel.findOne(clientQuery).lean().exec();
        if (client) {
          // Try to find user by matching client email/phone with user email/phone
          const userByEmail = await this.userModel.findOne({ email: client.email, shelterId, createdByEmployeeId: employeeId }).lean().exec();
          const userByPhone = await this.userModel.findOne({ phone: client.phone, shelterId, createdByEmployeeId: employeeId }).lean().exec();
          const matchingUser = userByEmail || userByPhone;
          if (matchingUser) {
            enrollIdFilter = matchingUser.enrollId || matchingUser.id;
          }
        }
      } else {
        // If not a valid ObjectId, treat it as enrollId directly
        const clientIdNum = parseInt(clientId, 10);
        if (!isNaN(clientIdNum)) {
          enrollIdFilter = clientIdNum;
        }
      }
    }

    // Filter by mobile number
    if (mobile) {
      const mobileConditions = [
        { phone: { $regex: mobile, $options: 'i' } },
        { mobile: { $regex: mobile, $options: 'i' } },
      ];
      if (query.$or) {
        // Combine with existing $or conditions
        query.$and = [
          { $or: query.$or },
          { $or: mobileConditions },
        ];
        delete query.$or;
      } else {
        query.$or = mobileConditions;
      }
    }

    // Search parameter - searches across Client ID, Client Name, Mobile Number, Email, Room Number
    if (search) {
      const searchTrimmed = search.trim();
      const searchConditions: any[] = [];

      // Search by Client Name (name field)
      searchConditions.push({ name: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Mobile Number (phone, mobile fields)
      searchConditions.push({ phone: { $regex: searchTrimmed, $options: 'i' } });
      searchConditions.push({ mobile: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Email
      searchConditions.push({ email: { $regex: searchTrimmed, $options: 'i' } });

      // Search by Client ID (enrollId or id) - try to parse as number first
      const searchAsNumber = parseInt(searchTrimmed, 10);
      if (!isNaN(searchAsNumber)) {
        searchConditions.push({ enrollId: searchAsNumber });
        searchConditions.push({ id: searchAsNumber });
      } else {
        // For non-numeric search, only use regex on enrollId (if it's stored as string)
        // Don't use regex on id field as it's a number and will cause cast errors
        searchConditions.push({ enrollId: { $regex: searchTrimmed, $options: 'i' } });
      }

      // Search by Room Number - find rooms matching the search term and get enrollIds from beds
      const roomQuery: any = { roomNumber: { $regex: searchTrimmed, $options: 'i' }, shelterId };
      const matchingRooms = await this.roomModel.find(roomQuery).lean().exec();

      const enrollIdsFromRooms: (number | string)[] = [];
      matchingRooms.forEach(room => {
        room.beds?.forEach((bed: any) => {
          if (bed.assignedUserId) {
            const enrollId = typeof bed.assignedUserId === 'string'
              ? parseInt(bed.assignedUserId, 10)
              : bed.assignedUserId;
            if (!isNaN(enrollId as number)) {
              enrollIdsFromRooms.push(enrollId as number);
              enrollIdsFromRooms.push(bed.assignedUserId);
            }
          }
        });
      });

      // Add enrollIds from rooms to search conditions
      if (enrollIdsFromRooms.length > 0) {
        const uniqueEnrollIds = [...new Set(enrollIdsFromRooms)];
        searchConditions.push({ enrollId: { $in: uniqueEnrollIds } });
        searchConditions.push({ id: { $in: uniqueEnrollIds } });
      }

      if (query.$or || query.$and) {
        // Combine with existing conditions
        if (query.$and) {
          query.$and.push({ $or: searchConditions });
        } else {
          query.$and = [
            { $or: query.$or },
            { $or: searchConditions },
          ];
          delete query.$or;
        }
      } else {
        query.$or = searchConditions;
      }
    }

    let users = await this.userModel.find(query).sort({ name: 1 }).lean().exec();

    // Filter by enrollId if clientId was provided
    if (enrollIdFilter) {
      const enrollIdNum = typeof enrollIdFilter === 'string' ? parseInt(enrollIdFilter, 10) : enrollIdFilter;
      users = users.filter(u => {
        const userEnrollId = u.enrollId || u.id;
        const userEnrollIdNum = typeof userEnrollId === 'string' ? parseInt(userEnrollId, 10) : userEnrollId;
        return userEnrollIdNum === enrollIdNum || userEnrollId === enrollIdFilter || userEnrollId === enrollIdFilter.toString();
      });
    }

    // Enrich with bed information
    users = await this.enrichWithBedInfo(users, roomNumber);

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

  // Get users by enroll ID
  async findByEnrollId(enrollId: string) {
    const enrollIdNum = parseInt(enrollId, 10);
    const query: any = isNaN(enrollIdNum)
      ? { enrollId }
      : { $or: [{ enrollId: enrollId }, { enrollId: enrollIdNum }, { id: enrollIdNum }] };
    console.log("query", query);
    const users = await this.userModel.find(query).sort({ name: 1 }).lean().exec();
    if (users.length === 0) {
      return {
        statusCode: 404,
        message: 'User not found',
        data: [],
      };
    }
    const data = await this.enrichWithShelterName(users);
    return {
      statusCode: 200,
      message: 'Success',
      data,
    };
  }

  // Add user to external API and local database
  async addUser(addUserDto: AddUserDto, shelterId: string, employeeId?: string) {
    // Check rate limit before calling live server API
    await this.checkRateLimit('CLIENTS', shelterId);

    // Get shelter to retrieve token and customerId
    const shelter = await this.shelterModel.findById(shelterId).exec();
    if (!shelter) {
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    // Use shelter's token/customerId or fallback to config
    const apiToken = shelter.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = shelter.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Check if user already exists (by id/enrollId) - check BEFORE calling external API
    const existing = await this.userModel.findOne({ id: addUserDto.enrollId });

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

    // Check for duplicate caresId (icCard) - must be globally unique
    // Validate BEFORE calling external API to fail fast
    if (addUserDto.caresId) {
      const existingUserByCaresId = await this.userModel.findOne({
        icCard: addUserDto.caresId,
      }).exec();
      // If found a user with same caresId, and it's not the current user being updated, throw error
      if (existingUserByCaresId && (!existing || existingUserByCaresId._id.toString() !== existing._id.toString())) {
        throw new ConflictException(`User with caresId ${addUserDto.caresId} already exists`);
      }
    }

    // Prepare request body for external API
    // NOTE: Do NOT include phone, shelterId, or createdByEmployeeId - these are ONLY for our local databases
    // The external API only accepts: enrollId, staffNumber, name, departmentId, punchPwd
    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      enrollId: addUserDto.enrollId,
      staffNumber: addUserDto.staffNumber,
      name: addUserDto.name,
      departmentId: addUserDto.departmentId,
      punchPwd: addUserDto.punchPwd,
      // phone is NOT sent to external API - only stored in our local database
    };

    this.logger.log(`Adding user to external API: ${addUserDto.name} (${addUserDto.staffNumber})`);
    this.logger.log(`Using API Token: ${apiToken}, Customer ID: ${customerId}`);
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
      // NOTE: phone, email, caresId, shelterId, and createdByEmployeeId are ONLY for our local database, NOT sent to external API
      const userData: CreateUserDto = {
        id: addUserDto.enrollId, // Use enrollId as id
        enrollId: addUserDto.enrollId.toString(),
        staffNumber: addUserDto.staffNumber,
        name: addUserDto.name,
        departmentId: addUserDto.departmentId,
        punchPwd: addUserDto.punchPwd,
        phone: addUserDto.phone, // Phone is ONLY stored in our local database, NOT sent to external API
        email: addUserDto.email, // Email is ONLY stored in our local database, NOT sent to external API
        icCard: addUserDto.caresId, // caresId maps to icCard in entity, ONLY stored in our local database, NOT sent to external API
        sex: addUserDto.gender === 'Male' ? '0' : addUserDto.gender === 'Female' ? '1' : addUserDto.gender || undefined, // gender maps to sex, ONLY stored in our local database, NOT sent to external API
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

    // Check rate limit before calling live server API
    await this.checkRateLimit('CLIENTS');

    // Get shelterId from first user to determine which shelter's credentials to use
    const firstEnrollId = removeUserDto.enrollId[0];
    const firstEnrollIdStr = typeof firstEnrollId === 'number' ? firstEnrollId.toString() : String(firstEnrollId);
    const firstUser = await this.userModel.findOne({
      $or: [
        { enrollId: firstEnrollIdStr },
        { id: typeof firstEnrollId === 'number' ? firstEnrollId : parseInt(firstEnrollIdStr, 10) },
      ],
    }).exec();

    let apiToken: string;
    let customerId: string;

    if (firstUser && firstUser.shelterId) {
      const shelter = await this.shelterModel.findById(firstUser.shelterId).exec();
      if (shelter) {
        apiToken = shelter.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = shelter.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      } else {
        // Fallback to config if shelter not found
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      }
    } else {
      // Fallback to config if no user found or no shelterId
      apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
      customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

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
    this.logger.log(`Using API Token: ${apiToken}, Customer ID: ${customerId}`);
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

    // Check rate limit before calling live server API
    await this.checkRateLimit('CLIENTS');

    // Find user in local database first to get shelterId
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

    // Get shelter to retrieve token and customerId
    let shelterId: string | undefined;
    if (existingUser.shelterId) {
      shelterId = existingUser.shelterId.toString();
    } else if (updateUserDto.shelterId) {
      shelterId = updateUserDto.shelterId;
    }

    let apiToken: string;
    let customerId: string;

    if (shelterId) {
      const shelter = await this.shelterModel.findById(shelterId).exec();
      if (shelter) {
        apiToken = shelter.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = shelter.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      } else {
        // Fallback to config if shelter not found
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      }
    } else {
      // Fallback to config if no shelterId
      apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
      customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

    // Validate and parse customer ID
    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0) {
      throw new Error(`Invalid customer ID: ${customerId}. Please check YUNATT_CUSTOMER_ID configuration.`);
    }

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
    this.logger.log(`Using API Token: ${apiToken}, Customer ID: ${customerId}`);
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
    if (updateUserDto.caresId !== undefined) {
      // Check for duplicate caresId (icCard) - must be globally unique
      // Allow the same user to keep their own caresId
      const existingUserByCaresId = await this.userModel.findOne({
        icCard: updateUserDto.caresId,
      }).exec();
      if (existingUserByCaresId && existingUserByCaresId._id.toString() !== existingUser._id.toString()) {
        throw new ConflictException(`User with caresId ${updateUserDto.caresId} already exists`);
      }
      // Map caresId to icCard field in entity
      updateData.icCard = updateUserDto.caresId;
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
      // No shelterIds, just return users with shelterName null, and map gender/caresId
      return users.map(u => ({
        ...u,
        shelterName: null,
        gender: u.sex === '0' ? 'Male' : u.sex === '1' ? 'Female' : u.sex || null,
        caresId: u.icCard || null,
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

    // Enrich users with shelterName and map gender/caresId
    // Use Promise.all to handle async lookups for users not found in batch
    const enrichedUsers = await Promise.all(
      users.map(async (user) => {
        const baseUser = {
          ...user,
          gender: user.sex === '0' ? 'Male' : user.sex === '1' ? 'Female' : user.sex || null,
          caresId: user.icCard || null,
        };
        if (!user.shelterId) {
          return { ...baseUser, shelterName: null };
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
          ...baseUser,
          shelterName: shelterName || null,
        };
      })
    );

    return enrichedUsers;
  }

  // Helper: Enrich user objects with bed information
  private async enrichWithBedInfo(users: Array<any>, roomNumberFilter?: string): Promise<Array<any>> {
    if (!users || users.length === 0) return [];

    // Get all enrollIds from users
    const enrollIds = users
      .map(u => {
        const enrollId = u.enrollId || u.id;
        if (typeof enrollId === 'string') {
          const num = parseInt(enrollId, 10);
          return isNaN(num) ? enrollId : num;
        }
        return enrollId;
      })
      .filter(id => id !== undefined && id !== null);

    if (enrollIds.length === 0) {
      return users.map(u => ({ ...u, bed: null }));
    }

    // Find all rooms with beds assigned to these enrollIds
    // If roomNumber filter is provided, filter rooms by roomNumber
    const roomQuery: any = {};
    if (roomNumberFilter) {
      roomQuery.roomNumber = roomNumberFilter;
    }
    const rooms = await this.roomModel.find(roomQuery).lean().exec();
    const enrollIdToBedMap = new Map<number | string, any>();

    rooms.forEach(room => {
      room.beds.forEach(bed => {
        if (bed.assignedUserId) {
          const bedEnrollId = typeof bed.assignedUserId === 'string'
            ? parseInt(bed.assignedUserId, 10)
            : bed.assignedUserId;

          // Check if this enrollId matches any user's enrollId
          if (enrollIds.includes(bedEnrollId) || enrollIds.includes(bed.assignedUserId)) {
            const bedInfo = {
              roomId: room._id.toString(),
              roomNumber: room.roomNumber,
              bedNumber: bed.bedNumber,
              floor: room.floor,
            };
            enrollIdToBedMap.set(bedEnrollId, bedInfo);
            enrollIdToBedMap.set(bed.assignedUserId, bedInfo);
            // Also store with string version
            if (typeof bed.assignedUserId === 'string') {
              enrollIdToBedMap.set(bed.assignedUserId, bedInfo);
            }
            if (typeof bedEnrollId === 'number') {
              enrollIdToBedMap.set(bedEnrollId.toString(), bedInfo);
            }
          }
        }
      });
    });

    // Enrich users with bed information
    const enrichedUsers = users.map(user => {
      const userEnrollId = user.enrollId || user.id;
      const userEnrollIdNum = typeof userEnrollId === 'string' ? parseInt(userEnrollId, 10) : userEnrollId;

      const bed = enrollIdToBedMap.get(userEnrollId) ||
        enrollIdToBedMap.get(userEnrollIdNum) ||
        enrollIdToBedMap.get(userEnrollId?.toString()) ||
        enrollIdToBedMap.get(userEnrollIdNum?.toString());

      return {
        ...user,
        bed: bed || null,
      };
    });

    // If roomNumber filter is provided, only return users with beds in matching rooms
    if (roomNumberFilter) {
      return enrichedUsers.filter(u => u.bed !== null && u.bed.roomNumber === roomNumberFilter);
    }

    return enrichedUsers;
  }

  // Get bed history by client ID
  async getBedHistoryByClientId(clientId: string, shelterId?: string) {
    // Find client - convert clientId to ObjectId if valid
    let clientQuery: any = {};

    if (Types.ObjectId.isValid(clientId)) {
      clientQuery._id = new Types.ObjectId(clientId);
    } else {
      clientQuery._id = clientId;
    }

    // If shelterId is provided, convert to ObjectId and filter
    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        clientQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        clientQuery.shelterId = shelterId;
      }
    }

    const client = await this.clientModel.findOne(clientQuery).lean().exec();

    if (!client) {
      // Try to find client without shelterId filter to give better error message
      let clientExists = false;
      if (shelterId) {
        const checkQuery: any = {};
        if (Types.ObjectId.isValid(clientId)) {
          checkQuery._id = new Types.ObjectId(clientId);
        } else {
          checkQuery._id = clientId;
        }
        const clientWithoutShelter = await this.clientModel.findOne(checkQuery).lean().exec();
        if (clientWithoutShelter) {
          clientExists = true;
        }
      }

      if (clientExists) {
        throw new BadRequestException(`Client with ID ${clientId} not found in this shelter. The client belongs to a different shelter.`);
      } else {
        throw new BadRequestException(`Client with ID ${clientId} not found`);
      }
    }

    // Find user by matching client email/phone
    const userQuery: any = {};
    if (shelterId) {
      // Convert shelterId to string for user query (users store shelterId as string)
      userQuery.shelterId = shelterId;
    }

    const userByEmail = await this.userModel.findOne({ ...userQuery, email: client.email }).lean().exec();
    const userByPhone = await this.userModel.findOne({ ...userQuery, phone: client.phone }).lean().exec();
    const user = userByEmail || userByPhone;

    if (!user) {
      return {
        client: {
          id: client._id,
          fullName: client.fullName,
          email: client.email,
          phone: client.phone,
        },
        user: null,
        bedHistory: [],
        message: 'No user found for this client',
      };
    }

    const enrollId = user.enrollId || user.id;
    const enrollIdNum = typeof enrollId === 'string' ? parseInt(enrollId, 10) : enrollId;

    // Get all check-in/check-out records for this enrollId
    const historyQuery: any = {
      $or: [
        { enrollId: enrollIdNum },
        { enrollId: enrollId },
        { enrollId: enrollId?.toString() },
      ],
    };
    if (shelterId) {
      // Convert shelterId to ObjectId for check-in/check-out query
      if (Types.ObjectId.isValid(shelterId)) {
        historyQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        historyQuery.shelterId = shelterId;
      }
    }

    // Get check-in/check-out records
    const checkInCheckOutHistory = await this.checkInCheckOutModel
      .find(historyQuery)
      .sort({ attendanceTime: -1 })
      .lean()
      .exec();

    // Get attendance records with bed information (manual entries)
    const attendanceHistory = await this.attendanceModel
      .find({
        ...historyQuery,
        source: 'manual',
        roomNumber: { $exists: true, $ne: null },
        bedNumber: { $exists: true, $ne: null },
      })
      .sort({ arriveTime: -1, arriveTimeStr: -1 })
      .lean()
      .exec();

    // Also get current bed assignment from rooms
    const roomQuery: any = {};
    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        roomQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        roomQuery.shelterId = shelterId;
      }
    }

    const rooms = await this.roomModel.find(roomQuery).lean().exec();
    let currentBed: any = null;

    for (const room of rooms) {
      const bed = room.beds.find((b: any) => {
        const bedEnrollId = b.assignedUserId;
        if (!bedEnrollId) return false;

        const bedEnrollIdNum = typeof bedEnrollId === 'string' ? parseInt(bedEnrollId, 10) : bedEnrollId;
        return bedEnrollIdNum === enrollIdNum ||
          bedEnrollId === enrollIdNum ||
          bedEnrollId === enrollIdNum.toString() ||
          bedEnrollId === enrollId.toString();
      });

      if (bed) {
        // Determine bed status: occupied > out of order > vacant
        let bedStatus = bed.status || 'vacant';
        if (bed.assignedUserId) {
          bedStatus = 'occupied';
        }

        currentBed = {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          bedNumber: bed.bedNumber,
          floor: room.floor,
          status: bedStatus,
        };
        break;
      }
    }

    // Combine and deduplicate bed history
    const bedHistoryMap = new Map<string, any>();

    // Add check-in/check-out records
    checkInCheckOutHistory.forEach(record => {
      const key = `${record.roomNumber}-${record.bedNumber}-${record.attendanceTime}`;
      if (!bedHistoryMap.has(key)) {
        bedHistoryMap.set(key, {
          roomNumber: record.roomNumber,
          roomId: record.roomId,
          bedNumber: record.bedNumber,
          action: record.action,
          attendanceTime: record.attendanceTime,
          userName: record.userName,
          enrollId: record.enrollId,
          source: 'check-in-check-out',
        });
      }
    });

    // Add attendance records (manual entries with bed info)
    attendanceHistory.forEach(record => {
      const timeKey = record.arriveTime || record.arriveTimeStr || Date.now();
      const key = `${record.roomNumber}-${record.bedNumber}-${timeKey}`;
      if (!bedHistoryMap.has(key)) {
        bedHistoryMap.set(key, {
          roomNumber: record.roomNumber,
          roomId: null, // Attendance records don't have roomId
          bedNumber: record.bedNumber,
          action: record.inout === 0 ? 'check-in' : 'check-out',
          attendanceTime: record.arriveTime ? new Date(record.arriveTime) : (record.arriveTimeStr ? new Date(record.arriveTimeStr) : new Date()),
          arriveTimeStr: record.arriveTimeStr,
          userName: record.staffName,
          enrollId: record.enrollId,
          source: 'attendance',
        });
      }
    });

    // Add current bed to history if it exists and not already in history
    if (currentBed) {
      const currentBedKey = `${currentBed.roomNumber}-${currentBed.bedNumber}-current`;
      if (!bedHistoryMap.has(currentBedKey)) {
        bedHistoryMap.set(currentBedKey, {
          roomNumber: currentBed.roomNumber,
          roomId: currentBed.roomId,
          bedNumber: currentBed.bedNumber,
          action: 'assigned',
          attendanceTime: new Date(), // Use current time for display
          userName: user.name,
          enrollId: enrollIdNum,
          source: 'current-assignment',
          isCurrent: true,
        });
      }
    }

    // Convert map to array and sort by time
    const allBedHistory = Array.from(bedHistoryMap.values()).sort((a, b) => {
      const timeA = a.attendanceTime instanceof Date ? a.attendanceTime.getTime() : (typeof a.attendanceTime === 'number' ? a.attendanceTime : new Date(a.attendanceTime).getTime());
      const timeB = b.attendanceTime instanceof Date ? b.attendanceTime.getTime() : (typeof b.attendanceTime === 'number' ? b.attendanceTime : new Date(b.attendanceTime).getTime());
      return timeB - timeA; // Sort descending (newest first)
    });

    return {
      client: {
        id: client._id,
        fullName: client.fullName,
        email: client.email,
        phone: client.phone,
      },
      user: {
        id: user.id,
        enrollId: user.enrollId,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      currentBed: currentBed,
      bedHistory: allBedHistory,
    };
  }

  // Get bed history by enrollId
  async getBedHistoryByEnrollId(enrollId: string | number, shelterId?: string) {
    // Convert enrollId to number if it's a string
    const enrollIdNum = typeof enrollId === 'string' ? parseInt(enrollId, 10) : enrollId;

    if (isNaN(enrollIdNum)) {
      throw new BadRequestException(`Invalid enrollId: ${enrollId}`);
    }

    // Find user by enrollId
    const userQuery: any = {
      $or: [
        { enrollId: enrollIdNum.toString() },
        { enrollId: enrollIdNum },
        { id: enrollIdNum },
      ],
    };

    if (shelterId) {
      userQuery.shelterId = shelterId;
    }

    const user = await this.userModel.findOne(userQuery).lean().exec();

    if (!user) {
      throw new BadRequestException(`User with enrollId ${enrollId} not found${shelterId ? ' in this shelter' : ''}`);
    }

    // Find client by matching email/phone with user
    const clientQuery: any = {
      $or: [
        { email: user.email },
        { phone: user.phone },
      ],
    };

    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        clientQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        clientQuery.shelterId = shelterId;
      }
    }

    const client = await this.clientModel.findOne(clientQuery).lean().exec();

    // Get all check-in/check-out records for this enrollId
    const historyQuery: any = {
      $or: [
        { enrollId: enrollIdNum },
        { enrollId: enrollIdNum.toString() },
        { enrollId: enrollId.toString() },
      ],
    };

    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        historyQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        historyQuery.shelterId = shelterId;
      }
    }

    // Get check-in/check-out records
    const checkInCheckOutHistory = await this.checkInCheckOutModel
      .find(historyQuery)
      .sort({ attendanceTime: -1 })
      .lean()
      .exec();

    // Get attendance records with bed information (manual entries)
    const attendanceHistory = await this.attendanceModel
      .find({
        ...historyQuery,
        source: 'manual',
        roomNumber: { $exists: true, $ne: null },
        bedNumber: { $exists: true, $ne: null },
      })
      .sort({ arriveTime: -1, arriveTimeStr: -1 })
      .lean()
      .exec();

    // Combine and deduplicate bed history
    const bedHistoryMap = new Map<string, any>();

    // Add check-in/check-out records
    checkInCheckOutHistory.forEach(record => {
      const key = `${record.roomNumber}-${record.bedNumber}-${record.attendanceTime}`;
      if (!bedHistoryMap.has(key)) {
        bedHistoryMap.set(key, {
          roomNumber: record.roomNumber,
          roomId: record.roomId,
          bedNumber: record.bedNumber,
          action: record.action,
          attendanceTime: record.attendanceTime,
          userName: record.userName,
          enrollId: record.enrollId,
          source: 'check-in-check-out',
        });
      }
    });

    // Add attendance records (manual entries with bed info)
    attendanceHistory.forEach(record => {
      const timeKey = record.arriveTime || record.arriveTimeStr || Date.now();
      const key = `${record.roomNumber}-${record.bedNumber}-${timeKey}`;
      if (!bedHistoryMap.has(key)) {
        bedHistoryMap.set(key, {
          roomNumber: record.roomNumber,
          roomId: null, // Attendance records don't have roomId
          bedNumber: record.bedNumber,
          action: record.inout === 0 ? 'check-in' : 'check-out',
          attendanceTime: record.arriveTime ? new Date(record.arriveTime) : (record.arriveTimeStr ? new Date(record.arriveTimeStr) : new Date()),
          arriveTimeStr: record.arriveTimeStr,
          userName: record.staffName,
          enrollId: record.enrollId,
          source: 'attendance',
        });
      }
    });

    // Also get current bed assignment from rooms
    const roomQuery: any = {};
    if (shelterId) {
      if (Types.ObjectId.isValid(shelterId)) {
        roomQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        roomQuery.shelterId = shelterId;
      }
    }

    const rooms = await this.roomModel.find(roomQuery).lean().exec();
    let currentBed: any = null;

    for (const room of rooms) {
      const bed = room.beds.find((b: any) => {
        const bedEnrollId = b.assignedUserId;
        if (!bedEnrollId) return false;

        const bedEnrollIdNum = typeof bedEnrollId === 'string' ? parseInt(bedEnrollId, 10) : bedEnrollId;
        return bedEnrollIdNum === enrollIdNum ||
          bedEnrollId === enrollIdNum ||
          bedEnrollId === enrollIdNum.toString() ||
          bedEnrollId === enrollId.toString();
      });

      if (bed) {
        // Determine bed status: occupied > out of order > vacant
        let bedStatus = bed.status || 'vacant';
        if (bed.assignedUserId) {
          bedStatus = 'occupied';
        }

        currentBed = {
          roomId: room._id.toString(),
          roomNumber: room.roomNumber,
          bedNumber: bed.bedNumber,
          floor: room.floor,
          status: bedStatus,
        };
        break;
      }
    }

    // Add current bed to history if it exists and not already in history
    if (currentBed) {
      const currentBedKey = `${currentBed.roomNumber}-${currentBed.bedNumber}-current`;
      if (!bedHistoryMap.has(currentBedKey)) {
        bedHistoryMap.set(currentBedKey, {
          roomNumber: currentBed.roomNumber,
          roomId: currentBed.roomId,
          bedNumber: currentBed.bedNumber,
          action: 'assigned',
          attendanceTime: new Date(), // Use current time for display
          userName: user.name,
          enrollId: enrollIdNum,
          source: 'current-assignment',
          isCurrent: true,
        });
      }
    }

    // Convert map to array and sort by time
    const allBedHistory = Array.from(bedHistoryMap.values()).sort((a, b) => {
      const timeA = a.attendanceTime instanceof Date ? a.attendanceTime.getTime() : (typeof a.attendanceTime === 'number' ? a.attendanceTime : new Date(a.attendanceTime).getTime());
      const timeB = b.attendanceTime instanceof Date ? b.attendanceTime.getTime() : (typeof b.attendanceTime === 'number' ? b.attendanceTime : new Date(b.attendanceTime).getTime());
      return timeB - timeA; // Sort descending (newest first)
    });

    return {
      user: {
        id: user.id,
        enrollId: user.enrollId,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      client: client ? {
        id: client._id,
        fullName: client.fullName,
        email: client.email,
        phone: client.phone,
      } : null,
      currentBed: currentBed,
      bedHistory: allBedHistory,
    };
  }
}

