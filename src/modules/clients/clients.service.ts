import { Injectable, Logger, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Client, ClientDocument } from './entities/client.entity';
import { CreateClientDto } from './dto/create-client.dto';
import { RemoveClientDto } from './dto/remove-client.dto';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';

@Injectable()
export class ClientsService {
  private readonly logger = new Logger(ClientsService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectModel(Client.name) private clientModel: Model<ClientDocument>,
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    // Fix email and phone indexes to be compound unique (email + facilityId, phone + facilityId)
    this.fixClientIndexes().catch(error => {
      this.logger.warn(`Failed to fix client indexes: ${error.message}`);
    });
  }

  // Check rate limit before calling live server API
  private async checkRateLimit(module: string, facilityId?: string): Promise<void> {
    const query: any = { module };
    if (facilityId) {
      query.facilityId = new Types.ObjectId(facilityId);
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

  /**
   * Ensure email and phone indexes are compound unique (email + facilityId, phone + facilityId)
   * This allows same email/phone in different facilities, but unique within each facility
   */
  private async fixClientIndexes() {
    try {
      // Fix email index
      try {
        await this.clientModel.collection.dropIndex('email_1');
        this.logger.log('Dropped existing email index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound
          this.logger.warn(`Error dropping email index: ${error.message}`);
        }
      }

      // Create compound unique index on email + facilityId
      await this.clientModel.collection.createIndex(
        { email: 1, facilityId: 1 },
        { unique: true, name: 'email_1_facilityId_1' }
      );
      this.logger.log('Created compound unique index on email + facilityId');

      // Fix phone index
      try {
        await this.clientModel.collection.dropIndex('phone_1');
        this.logger.log('Dropped existing phone index');
      } catch (error: any) {
        if (error.code !== 27) { // 27 = IndexNotFound
          this.logger.warn(`Error dropping phone index: ${error.message}`);
        }
      }

      // Create compound unique index on phone + facilityId
      await this.clientModel.collection.createIndex(
        { phone: 1, facilityId: 1 },
        { unique: true, name: 'phone_1_facilityId_1' }
      );
      this.logger.log('Created compound unique index on phone + facilityId');
    } catch (error: any) {
      this.logger.error(`Error fixing client indexes: ${error.message}`);
      // Don't throw - allow service to continue even if index fix fails
    }
  }

  // Create client (by employee) - employeeId is required
  // This is for MANUAL client creation only - synced clients should NOT use this method
  // NOTE: facilityId is ONLY for our local database - NEVER sent to any external API
  async create(createClientDto: CreateClientDto, employeeId: string) {
    if (!employeeId) {
      throw new BadRequestException('Employee ID is required to create a client');
    }

    // Verify employee exists and get their facilityId
    // The employee's facilityId will be used to connect the client to the facility
    const employee = await this.employeeModel.findById(employeeId).exec();
    if (!employee) {
      throw new NotFoundException(`Employee with ID ${employeeId} not found`);
    }

    if (!employee.facilityId) {
      throw new BadRequestException(`Employee with ID ${employeeId} does not have a facility assigned`);
    }

    // Get facilityId from employee record (NOT from DTO or token)
    // This facilityId is ONLY for our local database - NEVER sent to external API
    const actualFacilityId = employee.facilityId; // Keep as ObjectId

    // Verify facility exists
    const facility = await this.facilityModel.findById(actualFacilityId).exec();
    if (!facility) {
      throw new NotFoundException(`Facility with ID ${actualFacilityId} not found`);
    }

    // Check for duplicate email within the same facility (email is required)
    const existingClientByEmail = await this.clientModel.findOne({
      email: createClientDto.email,
      facilityId: actualFacilityId,
    }).exec();
    if (existingClientByEmail) {
      throw new ConflictException(`Client with email ${createClientDto.email} already exists in this facility`);
    }

    // Check for duplicate phone within the same facility (phone is required)
    const existingClientByPhone = await this.clientModel.findOne({
      phone: createClientDto.phone,
      facilityId: actualFacilityId,
    }).exec();
    if (existingClientByPhone) {
      throw new ConflictException(`Client with phone ${createClientDto.phone} already exists in this facility`);
    }

    // Create client in our local database
    // NOTE: facilityId and createdByEmployeeId are ONLY for our local database
    // These fields are NEVER sent to any external API (clients are only stored locally)
    const client = new this.clientModel({
      ...createClientDto,
      facilityId: actualFacilityId, // From employee's facility - ONLY for our database
      createdByEmployeeId: employeeId, // Employee who created this - ONLY for our database
    });

    return client.save();
  }

  // Get all clients (filtered to only active clients)
  // Optional filters: facilityId, search
  // If no filters provided, returns all active clients
  async findAll(facilityId?: string, search?: string) {
    const baseConditions: any = {
      isActive: true,
      status: 'active'
    };

    // Filter by facilityId if provided
    if (facilityId) {
      baseConditions.facilityId = new Types.ObjectId(facilityId);
    }

    let finalQuery: any;

    // Search functionality - searches in fullName, email, phone, caresId
    if (search) {
      const searchTrimmed = search.trim();
      const searchConditions = [
        { fullName: { $regex: searchTrimmed, $options: 'i' } },
        { email: { $regex: searchTrimmed, $options: 'i' } },
        { phone: { $regex: searchTrimmed, $options: 'i' } },
        { caresId: { $regex: searchTrimmed, $options: 'i' } },
      ];

      // Combine base conditions with search using $and
      finalQuery = {
        $and: [
          baseConditions,
          { $or: searchConditions },
        ],
      };
    } else {
      // No search, just use base conditions
      finalQuery = baseConditions;
    }

    return this.clientModel.find(finalQuery).sort({ fullName: 1 }).exec();
  }

  // Get all clients for a facility (filtered to only active clients)
  async findAllByFacility(facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    return this.clientModel.find({
      facilityId: facilityObjectId,
      isActive: true,
      status: 'active'
    }).sort({ fullName: 1 }).exec();
  }

  // Get client by ID (within facility)
  async findOne(id: string, facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    const client = await this.clientModel.findOne({ _id: id, facilityId: facilityObjectId }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found in this facility`);
    }
    return client;
  }

  // Get clients created by an employee (filtered to only active clients)
  async findByEmployee(employeeId: string, facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    return this.clientModel.find({
      createdByEmployeeId: employeeObjectId,
      facilityId: facilityObjectId,
      isActive: true,
      status: 'active',
    }).sort({ fullName: 1 }).exec();
  }

  // Update client
  async update(id: string, facilityId: string, updateData: Partial<CreateClientDto>) {
    // Find client by ID (don't restrict by facilityId initially, in case we're changing facility)
    const client = await this.clientModel.findById(id).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found`);
    }

    // Determine the target facilityId (use new one if provided, otherwise keep current)
    let targetFacilityId: Types.ObjectId;
    if (updateData.facilityId) {
      // Validate that the new facility exists
      const newFacility = await this.facilityModel.findById(updateData.facilityId).exec();
      if (!newFacility) {
        throw new NotFoundException(`Facility with ID ${updateData.facilityId} not found`);
      }
      targetFacilityId = new Types.ObjectId(updateData.facilityId);
    } else {
      // Use current facilityId or the one from token
      targetFacilityId = client.facilityId || new Types.ObjectId(facilityId);
    }

    // Check for duplicate email/phone in the TARGET facility (where client will be after update)
    const targetFacilityIdStr = targetFacilityId.toString();

    if (updateData.email && updateData.email !== client.email) {
      const existing = await this.clientModel.findOne({
        email: updateData.email,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${updateData.email} already exists in the target facility`);
      }
    } else if (updateData.facilityId && client.email) {
      // If changing facility, check if email conflicts in new facility
      const existing = await this.clientModel.findOne({
        email: client.email,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${client.email} already exists in the target facility`);
      }
    }

    if (updateData.phone && updateData.phone !== client.phone) {
      const existing = await this.clientModel.findOne({
        phone: updateData.phone,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${updateData.phone} already exists in the target facility`);
      }
    } else if (updateData.facilityId && client.phone) {
      // If changing facility, check if phone conflicts in new facility
      const existing = await this.clientModel.findOne({
        phone: client.phone,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${client.phone} already exists in the target facility`);
      }
    }

    // Update client data
    Object.assign(client, updateData);

    // Set facilityId if it was provided in updateData
    if (updateData.facilityId) {
      client.facilityId = targetFacilityId;
    }

    return client.save();
  }

  // Delete client
  async remove(id: string, facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    const client = await this.clientModel.findOne({ _id: id, facilityId: facilityObjectId }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found in this facility`);
    }

    // Delete related attendance records by matching client name with staffName
    // and ensuring they belong to the same facility
    const deletedAttendanceCount = await this.attendanceModel.deleteMany({
      staffName: client.fullName,
      facilityId: facilityObjectId,
    }).exec();

    this.logger.log(`Deleted ${deletedAttendanceCount.deletedCount} attendance records for client ${client.fullName} (ID: ${id})`);

    // Delete the client
    return this.clientModel.findByIdAndDelete(id).exec();
  }

  // Get client by ID for specific employee
  async findOneByEmployee(id: string, employeeId: string, facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
      facilityId: facilityObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }
    return client;
  }

  // Update client by employee (verify ownership)
  async updateByEmployee(id: string, employeeId: string, facilityId: string, updateData: Partial<CreateClientDto>) {
    const employeeObjectId = new Types.ObjectId(employeeId);
    // Find client by ID and employee (don't restrict by facilityId initially, in case we're changing facility)
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }

    // Determine the target facilityId (use new one if provided, otherwise keep current)
    let targetFacilityId: Types.ObjectId;
    if (updateData.facilityId) {
      // Validate that the new facility exists
      const newFacility = await this.facilityModel.findById(updateData.facilityId).exec();
      if (!newFacility) {
        throw new NotFoundException(`Facility with ID ${updateData.facilityId} not found`);
      }
      targetFacilityId = new Types.ObjectId(updateData.facilityId);
    } else {
      // Use current facilityId or the one from token
      targetFacilityId = client.facilityId || new Types.ObjectId(facilityId);
    }

    // Check for duplicate email/phone in the TARGET facility (where client will be after update)
    if (updateData.email && updateData.email !== client.email) {
      const existing = await this.clientModel.findOne({
        email: updateData.email,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${updateData.email} already exists in the target facility`);
      }
    } else if (updateData.facilityId && client.email) {
      // If changing facility, check if email conflicts in new facility
      const existing = await this.clientModel.findOne({
        email: client.email,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with email ${client.email} already exists in the target facility`);
      }
    }

    if (updateData.phone && updateData.phone !== client.phone) {
      const existing = await this.clientModel.findOne({
        phone: updateData.phone,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${updateData.phone} already exists in the target facility`);
      }
    } else if (updateData.facilityId && client.phone) {
      // If changing facility, check if phone conflicts in new facility
      const existing = await this.clientModel.findOne({
        phone: client.phone,
        facilityId: targetFacilityId,
        _id: { $ne: id },
      }).exec();
      if (existing) {
        throw new ConflictException(`Client with phone ${client.phone} already exists in the target facility`);
      }
    }

    // Update client data
    Object.assign(client, updateData);

    // Set facilityId if it was provided in updateData
    if (updateData.facilityId) {
      client.facilityId = targetFacilityId;
    }

    return client.save();
  }

  // Delete client by employee (verify ownership)
  async removeByEmployee(id: string, employeeId: string, facilityId: string) {
    const facilityObjectId = new Types.ObjectId(facilityId);
    const employeeObjectId = new Types.ObjectId(employeeId);
    const client = await this.clientModel.findOne({
      _id: id,
      createdByEmployeeId: employeeObjectId,
      facilityId: facilityObjectId,
    }).exec();
    if (!client) {
      throw new NotFoundException(`Client with ID ${id} not found for this employee`);
    }

    // Delete related attendance records by matching client name with staffName
    // and ensuring they belong to the same facility
    const deletedAttendanceCount = await this.attendanceModel.deleteMany({
      staffName: client.fullName,
      facilityId: facilityObjectId,
    }).exec();

    this.logger.log(`Deleted ${deletedAttendanceCount.deletedCount} attendance records for client ${client.fullName} (ID: ${id})`);

    // Delete the client
    return this.clientModel.findByIdAndDelete(id).exec();
  }

  // Remove clients from external API (Yunatt) and local database
  async removeClient(removeClientDto: RemoveClientDto, facilityId?: string) {
    // Check rate limit before calling live server API
    await this.checkRateLimit('CLIENTS', facilityId);

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

    // Get token from facility if facilityId provided
    let apiToken: string;
    if (facilityId) {
      const facility = await this.facilityModel.findById(facilityId).exec();
      if (facility && facility.token) {
        apiToken = facility.token;
      } else {
        // Fallback to config if facility not found or no token
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
      }
    } else {
      // Try to get facilityId from first client if clientIds provided
      if (removeClientDto.clientIds && removeClientDto.clientIds.length > 0) {
        const firstClient = await this.clientModel.findById(removeClientDto.clientIds[0]).exec();
        if (firstClient && firstClient.facilityId) {
          const facility = await this.facilityModel.findById(firstClient.facilityId).exec();
          if (facility && facility.token) {
            apiToken = facility.token;
          } else {
            apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
          }
        } else {
          apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        }
      } else {
        // Fallback to config
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
      }
    }

    // Prepare request body for external API
    const requestBody = {
      apiToken,
      enrollId: removeClientDto.enrollId,
    };

    this.logger.log(`Removing clients from external API: ${removeClientDto.enrollId.join(', ')}`);
    this.logger.log(`Using API Token: ${apiToken}`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/removeUser`);
    this.logger.log(`Request payload: ${JSON.stringify(requestBody)}`);

    let externalApiSuccess = false;
    let externalApiResponse: any = null;
    let externalApiError: string | null = null;
    const startTime = Date.now();

    // Try to remove from external API first
    try {
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/removeUser`, requestBody)
      );

      const endTime = Date.now();
      const durationMs = endTime - startTime;

      if (response.data.result !== 200) {
        externalApiError = `External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`;
        this.logger.warn(externalApiError);

        try {
          await this.apiSyncLogModel.create({
            facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
            url: `${baseUrl}/removeUser`,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'FAILURE',
            statusCode: response.data.result,
            errorMessage: externalApiError || undefined,
            module: 'CLIENTS',
            metadata: { requestBody, enrollIds: removeClientDto.enrollId }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
      } else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
        this.logger.log(`Clients successfully removed from external API: ${response.data.msg || 'Success'}`);

        try {
          await this.apiSyncLogModel.create({
            facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
            url: `${baseUrl}/removeUser`,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'SUCCESS',
            statusCode: 200,
            module: 'CLIENTS',
            metadata: { requestBody, enrollIds: removeClientDto.enrollId }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
      }
    } catch (error: any) {
      const endTime = Date.now();
      const durationMs = endTime - startTime;

      externalApiError = error.message || 'Failed to connect to external API';
      this.logger.warn(`External API call failed: ${externalApiError}. Will still remove from local database.`);

      try {
        await this.apiSyncLogModel.create({
          facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
          url: `${baseUrl}/removeUser`,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs,
          status: 'FAILURE',
          errorMessage: externalApiError || undefined,
          module: 'CLIENTS',
          metadata: { requestBody, enrollIds: removeClientDto.enrollId }
        });
      } catch (logError) {
        this.logger.error(`Failed to save sync log: ${logError.message}`);
      }
    }

    // Always remove from local database regardless of external API result
    const removedClients: string[] = [];
    const notFoundClients: string[] = [];

    // Delete attendance records by enrollId first (before deleting clients)
    // Handle both number and string formats for enrollId
    if (removeClientDto.enrollId && removeClientDto.enrollId.length > 0) {
      const enrollIds = removeClientDto.enrollId.map(id => {
        if (typeof id === 'string') {
          return parseInt(id, 10);
        }
        return id;
      }).filter(id => !isNaN(id) && id > 0); // Filter out invalid numbers

      if (enrollIds.length > 0) {
        // Delete attendance records by enrollId (enrollId is stored as number in attendance records)
        const deletedAttendanceCount = await this.attendanceModel.deleteMany({
          enrollId: { $in: enrollIds },
        }).exec();
        this.logger.log(`Deleted ${deletedAttendanceCount.deletedCount} attendance records for enrollIds: ${removeClientDto.enrollId.join(', ')}`);
      }
    }

    // Delete clients by IDs if provided
    if (removeClientDto.clientIds && removeClientDto.clientIds.length > 0) {
      for (const clientId of removeClientDto.clientIds) {
        try {
          if (!Types.ObjectId.isValid(clientId)) {
            this.logger.warn(`Invalid client ID format: ${clientId}`);
            notFoundClients.push(clientId);
            continue;
          }

          const client = await this.clientModel.findById(clientId).exec();
          if (client) {
            // Delete related attendance records by matching client name with staffName
            // and ensuring they belong to the same facility
            if (client.facilityId) {
              const deletedAttendanceCount = await this.attendanceModel.deleteMany({
                staffName: client.fullName,
                facilityId: client.facilityId,
              }).exec();
              this.logger.log(`Deleted ${deletedAttendanceCount.deletedCount} attendance records for client ${client.fullName} (ID: ${clientId})`);
            }

            await this.clientModel.findByIdAndDelete(clientId).exec();
            removedClients.push(clientId);
            this.logger.log(`Client removed from local database: ${clientId}`);
          } else {
            notFoundClients.push(clientId);
            this.logger.warn(`Client not found in local database: ${clientId}`);
          }
        } catch (error: any) {
          this.logger.error(`Error removing client ${clientId} from local database: ${error.message}`);
          notFoundClients.push(clientId);
        }
      }
    }

    // Return result with status of both operations
    const result: any = {
      message: externalApiSuccess
        ? 'Clients removed from external API and local database'
        : 'Clients removed from local database (external API failed)',
      localDatabase: {
        removed: removedClients,
        notFound: notFoundClients,
        totalRequested: removeClientDto.clientIds?.length || 0,
        totalRemoved: removedClients.length,
        totalNotFound: notFoundClients.length,
      },
    };

    if (externalApiSuccess) {
      result.externalApiResponse = externalApiResponse;
    } else {
      result.externalApiError = externalApiError;
    }

    // Always return result - don't throw error even if external API failed
    // The response will indicate what succeeded/failed via the result object
    return result;
  }
}

