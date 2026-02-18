import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Device, DeviceDocument } from './entities/device.entity';
import { Facility, FacilityDocument } from '../facilities/entities/facility.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';
import { AddDeviceDto } from './dto/add-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';
import { EmailService } from '../email/email.service';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    @InjectModel(Facility.name) private facilityModel: Model<FacilityDocument>,
    @InjectModel(ApiSyncLog.name) private apiSyncLogModel: Model<ApiSyncLogDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) { }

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

  // Add device to external API and local database
  async addDevice(addDeviceDto: AddDeviceDto, facilityId: string) {
    if (!facilityId) {
      throw new BadRequestException('Facility ID is required to create a device');
    }

    // Check rate limit before calling live server API
    await this.checkRateLimit('DEVICES', facilityId);

    // Get facility to retrieve token and customerId
    const facility = await this.facilityModel.findById(facilityId).exec();
    if (!facility) {
      throw new BadRequestException(`Facility with ID ${facilityId} not found`);
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    // Use facility's token/customerId or fallback to config
    const apiToken = facility.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = facility.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Prepare request body for external API
    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      series: addDeviceDto.series,
      type: addDeviceDto.type,
      name: addDeviceDto.name,
      departmentIds: addDeviceDto.departmentIds,
      modelname: addDeviceDto.modelname || '',
    };

    this.logger.log(`Adding device to external API: ${addDeviceDto.name} (${addDeviceDto.series})`);
    this.logger.log(`Using API Token: ${apiToken}, Customer ID: ${customerId}`);
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/addDevice`);

    const startTime = Date.now();
    try {
      // Call external API
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/addDevice`, requestBody)
      );

      const endTime = Date.now();
      const durationMs = endTime - startTime;

      if (response.data.result !== 200) {
        // Log failure details before throwing
        try {
          await this.apiSyncLogModel.create({
            facilityId: new Types.ObjectId(facilityId),
            url: `${baseUrl}/addDevice`,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'FAILURE',
            statusCode: response.data.result,
            errorMessage: `External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`,
            module: 'DEVICES',
            metadata: { requestBody }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
      }

      // Log success
      try {
        await this.apiSyncLogModel.create({
          facilityId: new Types.ObjectId(facilityId),
          url: `${baseUrl}/addDevice`,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs,
          status: 'SUCCESS',
          statusCode: 200,
          module: 'DEVICES',
          metadata: { requestBody }
        });
      } catch (logError) {
        this.logger.error(`Failed to save sync log: ${logError.message}`);
      }

      this.logger.log(`Device successfully added to external API: ${response.data.msg || 'Success'}`);

      // Save to local database (location, machineType, and machineFor are only for local DB, not sent to external API)
      // Convert facilityId to ObjectId for proper storage and querying
      const facilityObjectId = new Types.ObjectId(facilityId);

      const deviceData = {
        series: addDeviceDto.series,
        type: addDeviceDto.type,
        name: addDeviceDto.name,
        departmentIds: addDeviceDto.departmentIds,
        modelname: addDeviceDto.modelname,
        location: addDeviceDto.location, // Only stored in local database
        machineType: addDeviceDto.machineType, // Only stored in local database
        machineFor: addDeviceDto.machineFor, // Only stored in local database
        customerId: parseInt(customerId, 10),
        facilityId: facilityObjectId, // Set facilityId as ObjectId from token
      };

      // Check if device already exists within the same facility
      const existing = await this.deviceModel.findOne({
        series: deviceData.series,
        facilityId: facilityObjectId,
      });
      if (existing) {
        // Update existing device
        const updated = await this.deviceModel.findByIdAndUpdate(existing._id, deviceData, {
          new: true,
        });
        if (!updated) {
          throw new Error('Failed to update device in local database');
        }
        this.logger.log(`Device updated in local database: ${deviceData.name}`);
        // Enrich with facility name
        const [enrichedDevice] = await this.enrichWithFacilityName([updated.toObject()]);
        return {
          message: 'Device added to external API and updated in local database',
          externalApiResponse: response.data,
          localDevice: enrichedDevice,
        };
      } else {
        // Create new device
        const created = await this.deviceModel.create(deviceData);
        this.logger.log(`Device created in local database: ${deviceData.name}`);
        // Enrich with facility name
        const [enrichedDevice] = await this.enrichWithFacilityName([created.toObject()]);
        return {
          message: 'Device added to external API and saved to local database',
          externalApiResponse: response.data,
          localDevice: enrichedDevice,
        };
      }
    } catch (error) {
      // Catch-all for other errors (network etc)
      const endTime = Date.now();
      const durationMs = endTime - startTime;

      // Avoid double logging if we already logged in the 200 check above (re-thrown error)
      // But difficult to detect here. Simplest is to log again or check error message?
      // Actually the re-throw above assumes we haven't logged yet? No, I added logging there.
      // So if it's the specific Error from above, we might log twice if we don't check.
      // However, the catch block captures the error thrown.

      if (!error.message.startsWith('External API error')) {
        try {
          await this.apiSyncLogModel.create({
            facilityId: new Types.ObjectId(facilityId),
            url: `${baseUrl}/addDevice`,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'FAILURE',
            errorMessage: error.message,
            module: 'DEVICES',
            metadata: { requestBody }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
      }

      this.logger.error(`Error adding device: ${error.message}`, error.stack);
      throw error;
    }
  }

  // Get all devices with facility name - optional facilityId filter for admin
  async findAll(facilityId?: string) {
    const query: any = {};
    if (facilityId) {
      // Handle both ObjectId and string formats
      if (Types.ObjectId.isValid(facilityId)) {
        query.facilityId = new Types.ObjectId(facilityId);
      } else {
        query.facilityId = facilityId;
      }
    }
    const devices = await this.deviceModel.find(query).sort({ name: 1 }).lean().exec();
    return this.enrichWithFacilityName(devices);
  }

  // Get all devices for a facility with facility name
  async findByFacility(facilityId: string) {
    // Try both ObjectId and string formats to ensure we find all devices
    // Mongoose should handle both, but we'll be explicit
    let facilityObjectId: Types.ObjectId;
    try {
      facilityObjectId = new Types.ObjectId(facilityId);
    } catch (error) {
      this.logger.error(`Invalid facilityId format: ${facilityId}`);
      throw new BadRequestException(`Invalid facility ID format: ${facilityId}`);
    }

    this.logger.log(`Querying devices for facility: ${facilityId} (ObjectId: ${facilityObjectId.toString()})`);

    // Query with $or to match both ObjectId and string formats (for backward compatibility)
    // This handles cases where some devices might have string facilityId and others have ObjectId
    const query = {
      $or: [
        { facilityId: facilityObjectId },
        { facilityId: facilityId }, // Also match string format
        { facilityId: facilityObjectId.toString() } // Match string representation of ObjectId
      ]
    };
    this.logger.log(`Query filter: ${JSON.stringify(query)}`);

    const devices = await this.deviceModel.find(query).sort({ name: 1 }).lean().exec();

    this.logger.log(`Found ${devices.length} devices for facility ${facilityId}`);

    // Log all device series and facilityIds for debugging
    if (devices.length > 0) {
      devices.forEach((device, index) => {
        const deviceFacilityId = device.facilityId?.toString ? device.facilityId.toString() : String(device.facilityId);
        const facilityIdType = device.facilityId instanceof Types.ObjectId ? 'ObjectId' : typeof device.facilityId;
        this.logger.log(`Device ${index + 1}: series=${device.series}, facilityId=${deviceFacilityId} (${facilityIdType}), name=${device.name}`);
      });
    } else {
      // Debug: Check what devices exist in the database for this facility
      this.logger.warn(`No devices found with $or query. Checking all devices in database...`);

      // Try to find devices with raw query to see what's actually stored
      const allDevices = await this.deviceModel.find({}).select('series facilityId name').lean().exec();
      this.logger.log(`Total devices in database: ${allDevices.length}`);

      // Check devices that might match this facilityId (in any format)
      const matchingDevices = allDevices.filter(device => {
        const deviceFacilityId = device.facilityId?.toString ? device.facilityId.toString() : String(device.facilityId);
        return deviceFacilityId === facilityId ||
          deviceFacilityId === facilityObjectId.toString() ||
          (device.facilityId instanceof Types.ObjectId && device.facilityId.equals(facilityObjectId));
      });

      this.logger.log(`Found ${matchingDevices.length} devices that might match facility ${facilityId} (checking all formats):`);
      matchingDevices.forEach((device, index) => {
        const deviceFacilityId = device.facilityId?.toString ? device.facilityId.toString() : String(device.facilityId);
        const facilityIdType = device.facilityId instanceof Types.ObjectId ? 'ObjectId' : typeof device.facilityId;
        this.logger.log(`  Matching Device ${index + 1}: series=${device.series}, facilityId=${deviceFacilityId} (${facilityIdType}), name=${device.name}`);
      });

      // Also show first 10 devices regardless of facility
      this.logger.log(`First 10 devices in database (all facilities):`);
      allDevices.slice(0, 10).forEach((device, index) => {
        const deviceFacilityId = device.facilityId?.toString ? device.facilityId.toString() : String(device.facilityId);
        const facilityIdType = device.facilityId instanceof Types.ObjectId ? 'ObjectId' : typeof device.facilityId;
        this.logger.log(`  Device ${index + 1}: series=${device.series}, facilityId=${deviceFacilityId} (${facilityIdType}), name=${device.name}`);
      });
    }

    return this.enrichWithFacilityName(devices);
  }

  /**
   * Enrich devices with facility name
   */
  private async enrichWithFacilityName(devices: any[]) {
    if (!devices || devices.length === 0) {
      return devices;
    }

    // Get all unique facilityIds
    const facilityIds = [...new Set(devices.map(d => d.facilityId).filter((id): id is any => !!id))];

    // Fetch facilities
    const facilities = facilityIds.length > 0
      ? await this.facilityModel.find({ _id: { $in: facilityIds } }).select('_id name').lean().exec()
      : [];

    // Create map of facilityId -> facilityName
    const facilityMap = new Map<string, string>();
    facilities.forEach(s => facilityMap.set(s._id.toString(), s.name));

    // Add facilityName to each device
    return devices.map(device => ({
      ...device,
      facilityName: device.facilityId ? facilityMap.get(device.facilityId.toString()) || null : null,
    }));
  }

  // Get device by series (within facility) with facility name
  async findBySeries(series: string, facilityId?: string) {
    const query: any = { series };
    if (facilityId) {
      // Convert string facilityId to ObjectId for proper query matching
      query.facilityId = new Types.ObjectId(facilityId);
    }
    const device = await this.deviceModel.findOne(query).lean().exec();
    if (!device) {
      return null;
    }
    const [enriched] = await this.enrichWithFacilityName([device]);
    return enriched;
  }

  // Check device online status
  async checkDeviceStatus(series: string, facilityId?: string) {
    // Check rate limit before calling live server API
    await this.checkRateLimit('DEVICES', facilityId);

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

    // Get token and customerId from facility if facilityId provided
    let apiToken: string;
    let customerId: string;

    if (facilityId) {
      const facility = await this.facilityModel.findById(facilityId).exec();
      if (facility) {
        apiToken = facility.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = facility.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      } else {
        // Fallback to config if facility not found
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      }
    } else {
      // Try to find facility by device series
      const device = await this.deviceModel.findOne({ series }).exec();
      if (device && device.facilityId) {
        const facility = await this.facilityModel.findById(device.facilityId).exec();
        if (facility) {
          apiToken = facility.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
          customerId = facility.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
        } else {
          apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
          customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
        }
      } else {
        // Fallback to config
        apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
        customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
      }
    }

    // Validate customer ID
    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0) {
      throw new Error(`Invalid customer ID: ${customerId}. Please check YUNATT_CUSTOMER_ID configuration.`);
    }

    // Build URL with query parameters
    const url = `${baseUrl}/getDeviceOnlineStatus?apiToken=${apiToken}&cusId=${cusIdValue}&series=${series}`;

    this.logger.log(`Checking device online status: ${series}`);
    this.logger.log(`Using API Token: ${apiToken}, Customer ID: ${customerId}`);
    this.logger.log(`🔗 Calling API URL: ${url}`);

    const startTime = Date.now();
    try {
      const response = await firstValueFrom(
        this.httpService.get(url)
      );

      const endTime = Date.now();
      const durationMs = endTime - startTime;

      if (response.data.result !== 200) {
        // Log failure
        try {
          await this.apiSyncLogModel.create({
            facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
            url,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'FAILURE',
            statusCode: response.data.result,
            errorMessage: `External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`,
            module: 'DEVICES',
            metadata: { series }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
      }

      // Log success
      try {
        await this.apiSyncLogModel.create({
          facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
          url,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs,
          status: 'SUCCESS',
          statusCode: 200,
          module: 'DEVICES',
          metadata: { series }
        });
      } catch (logError) {
        this.logger.error(`Failed to save sync log: ${logError.message}`);
      }

      this.logger.log(`Device status retrieved: ${response.data.data?.name || series} - ${response.data.data?.status === 1 ? 'Online' : 'Offline'}`);

      return {
        message: 'Device status retrieved successfully',
        data: {
          series: response.data.data?.series || series,
          name: response.data.data?.name || 'Unknown',
          status: response.data.data?.status || 0,
          statusText: response.data.data?.status === 1 ? 'Online' : 'Offline',
        },
        externalApiResponse: response.data,
      };
    } catch (error) {
      const endTime = Date.now();
      const durationMs = endTime - startTime;

      if (!error.message.startsWith('External API error')) {
        try {
          await this.apiSyncLogModel.create({
            facilityId: facilityId ? new Types.ObjectId(facilityId) : undefined,
            url,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            durationMs,
            status: 'FAILURE',
            errorMessage: error.message,
            module: 'DEVICES',
            metadata: { series }
          });
        } catch (logError) {
          this.logger.error(`Failed to save sync log: ${logError.message}`);
        }
      }

      this.logger.error(`Error checking device status: ${error.message}`, error.stack);
      throw error;
    }
  }

  // Update device (Admin only) - Updates only local database
  async updateDevice(series: string, updateDeviceDto: UpdateDeviceDto) {
    // Find device by series
    const device = await this.deviceModel.findOne({ series }).exec();

    if (!device) {
      throw new BadRequestException(`Device with series ${series} not found`);
    }

    // Validate new facility exists if facilityId is being updated
    const newFacilityId = updateDeviceDto.facilityId ? new Types.ObjectId(updateDeviceDto.facilityId) : device.facilityId;
    if (updateDeviceDto.facilityId) {
      const facility = await this.facilityModel.findById(updateDeviceDto.facilityId).exec();
      if (!facility) {
        throw new BadRequestException(`Facility with ID ${updateDeviceDto.facilityId} not found`);
      }
      this.logger.log(`Updating device ${series} to facility: ${facility.name} (${facility.code})`);
    }

    // If series is being updated, check if new series already exists in the target facility
    // Use new facilityId if provided, otherwise use current facilityId
    if (updateDeviceDto.series && updateDeviceDto.series !== series) {
      const newSeries = updateDeviceDto.series.trim();
      const existingDevice = await this.deviceModel.findOne({
        series: newSeries,
        facilityId: newFacilityId // Check in the target facility (new or current)
      }).exec();

      if (existingDevice && existingDevice._id.toString() !== device._id.toString()) {
        throw new BadRequestException(`Device with series ${newSeries} already exists in the target facility`);
      }
    }

    // Prepare update data (only include fields that are provided)
    const updateData: any = {};

    if (updateDeviceDto.series !== undefined) {
      updateData.series = updateDeviceDto.series.trim();
    }
    if (updateDeviceDto.name !== undefined) updateData.name = updateDeviceDto.name;
    if (updateDeviceDto.type !== undefined) updateData.type = updateDeviceDto.type;
    if (updateDeviceDto.departmentIds !== undefined) updateData.departmentIds = updateDeviceDto.departmentIds;
    if (updateDeviceDto.staffIds !== undefined) updateData.staffIds = updateDeviceDto.staffIds;
    if (updateDeviceDto.spstaffIds !== undefined) updateData.spstaffIds = updateDeviceDto.spstaffIds;
    if (updateDeviceDto.modelname !== undefined) updateData.modelname = updateDeviceDto.modelname;
    if (updateDeviceDto.ip !== undefined) updateData.ip = updateDeviceDto.ip;
    if (updateDeviceDto.remark !== undefined) updateData.remark = updateDeviceDto.remark;
    if (updateDeviceDto.location !== undefined) updateData.location = updateDeviceDto.location;
    if (updateDeviceDto.machineType !== undefined) updateData.machineType = updateDeviceDto.machineType;
    if (updateDeviceDto.machineFor !== undefined) updateData.machineFor = updateDeviceDto.machineFor;
    if (updateDeviceDto.facilityId !== undefined) {
      // Convert string to ObjectId if provided
      const newFacilityObjectId = new Types.ObjectId(updateDeviceDto.facilityId);
      updateData.facilityId = newFacilityObjectId;
      this.logger.log(`Updating device ${series} facilityId from ${device.facilityId.toString()} to ${newFacilityObjectId.toString()}`);
    }

    // Log update data (convert ObjectId to string for logging)
    const updateDataForLog = { ...updateData };
    if (updateDataForLog.facilityId) {
      updateDataForLog.facilityId = updateDataForLog.facilityId.toString();
    }
    this.logger.log(`Update data: ${JSON.stringify(updateDataForLog)}`);

    // Update device
    const updated = await this.deviceModel.findByIdAndUpdate(
      device._id,
      updateData,
      { new: true, runValidators: true }
    ).exec();

    if (!updated) {
      throw new BadRequestException(`Failed to update device with series ${series}`);
    }

    // Verify the update was successful by re-fetching from database
    const verifiedDevice = await this.deviceModel.findById(device._id).lean().exec();
    if (!verifiedDevice) {
      throw new BadRequestException(`Device not found after update`);
    }

    // Verify the update was successful
    this.logger.log(`Device updated - Old facilityId: ${device.facilityId.toString()}, New facilityId: ${verifiedDevice.facilityId.toString()}`);

    const facilityUpdated = updateDeviceDto.facilityId && updateDeviceDto.facilityId.toString() !== device.facilityId.toString();
    const seriesUpdated = updateDeviceDto.series && updateDeviceDto.series !== series;

    this.logger.log(`Device updated by admin: ${series} -> ${verifiedDevice.series} (${verifiedDevice.name})${facilityUpdated ? `, moved to facility ${updateDeviceDto.facilityId}` : ''}`);

    // Verify device can be found in new facility using the same query that findByFacility uses
    if (facilityUpdated && updateDeviceDto.facilityId) {
      const newFacilityObjectId = new Types.ObjectId(updateDeviceDto.facilityId);
      const verifyDevice = await this.deviceModel.findOne({
        _id: device._id,
        facilityId: newFacilityObjectId
      }).lean().exec();
      this.logger.log(`Verification: Device found in new facility (${updateDeviceDto.facilityId}): ${verifyDevice ? 'YES' : 'NO'}`);

      if (!verifyDevice) {
        this.logger.error(`CRITICAL: Device ${series} was updated but cannot be found in new facility ${updateDeviceDto.facilityId}`);
        this.logger.error(`Device facilityId in DB: ${verifiedDevice.facilityId}, Type: ${verifiedDevice.facilityId?.constructor?.name}`);
        this.logger.error(`Query facilityId: ${newFacilityObjectId.toString()}, Type: ObjectId`);
      }
    }

    // Use verifiedDevice instead of updated for response
    const deviceForResponse = verifiedDevice;

    // Enrich with facility name
    const [enrichedDevice] = await this.enrichWithFacilityName([deviceForResponse]);

    return {
      message: 'Device updated successfully',
      device: enrichedDevice,
      seriesUpdated: seriesUpdated,
      facilityUpdated: facilityUpdated,
      oldSeries: series,
      newSeries: deviceForResponse.series,
      oldFacilityId: device.facilityId.toString(),
      newFacilityId: deviceForResponse.facilityId.toString(),
    };
  }

  // Admin only: Hard delete a device from the database
  async hardDeleteDevice(series: string) {
    this.logger.log(`Hard deleting device: ${series}`);

    // Find device by series
    const device = await this.deviceModel.findOne({ series }).exec();

    if (!device) {
      throw new NotFoundException(`Device with series ${series} not found`);
    }

    // Get facility name for logging
    let facilityName = 'Unknown Facility';
    if (device.facilityId) {
      const facility = await this.facilityModel.findById(device.facilityId).exec();
      if (facility) {
        facilityName = facility.name;
      }
    }

    // Hard delete from database
    await this.deviceModel.deleteOne({ _id: device._id }).exec();

    this.logger.log(`Device hard deleted: ${device.name} (${series}) from facility: ${facilityName}`);

    return {
      message: 'Device permanently deleted',
      deletedDevice: {
        series: device.series,
        name: device.name,
        facilityId: device.facilityId?.toString(),
        facilityName: facilityName,
        customerId: device.customerId,
      },
    };
  }

  // Facility users: Request to delete a device (sends email to support)
  async requestDeleteDevice(series: string, facilityId: string) {
    this.logger.log(`Delete request for device: ${series} from facility: ${facilityId}`);

    // Find device by series and facilityId
    const facilityObjectId = new Types.ObjectId(facilityId);
    const device = await this.deviceModel.findOne({
      series,
      $or: [
        { facilityId: facilityObjectId },
        { facilityId: facilityId },
      ]
    }).exec();

    if (!device) {
      throw new NotFoundException(`Device with series ${series} not found in your facility`);
    }

    // Get facility details
    const facility = await this.facilityModel.findById(facilityId).exec();
    if (!facility) {
      throw new BadRequestException(`Facility with ID ${facilityId} not found`);
    }

    // Send email to support
    const supportEmail = 'support@ezattain.com';
    const emailSubject = `Device Deletion Request - ${facility.name}`;
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Device Deletion Request</title>
      </head>
      <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
        <div style="background: linear-gradient(135deg, #e74c3c 0%, #c0392b 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
          <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Device Deletion Request</h1>
        </div>
        <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
          <h2 style="color: #e74c3c; margin-top: 0; font-size: 24px;">Request Details</h2>
          <p style="font-size: 16px; color: #555;">
            A facility has requested to delete a device from the system. Please review the details below:
          </p>
          
          <div style="background-color: #fdf2f2; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #e74c3c;">
            <h3 style="color: #c0392b; margin-top: 0;">Facility Information</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333; width: 140px;">Facility Name:</td>
                <td style="padding: 10px 0; color: #555;">${facility.name}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Facility Code:</td>
                <td style="padding: 10px 0; color: #555;">${facility.code || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Customer ID:</td>
                <td style="padding: 10px 0; color: #555; font-family: monospace; font-size: 16px;">${facility.customerId || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Facility ID:</td>
                <td style="padding: 10px 0; color: #555; font-family: monospace; font-size: 12px;">${facilityId}</td>
              </tr>
            </table>
          </div>

          <div style="background-color: #fff3e0; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #ff9800;">
            <h3 style="color: #e65100; margin-top: 0;">Device Information</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333; width: 140px;">Device Name:</td>
                <td style="padding: 10px 0; color: #555;">${device.name}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Series Number:</td>
                <td style="padding: 10px 0; color: #555; font-family: monospace; font-size: 16px; font-weight: bold;">${device.series}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Device Type:</td>
                <td style="padding: 10px 0; color: #555;">${device.type}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Model:</td>
                <td style="padding: 10px 0; color: #555;">${device.modelname || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Location:</td>
                <td style="padding: 10px 0; color: #555;">${device.location || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Machine Type:</td>
                <td style="padding: 10px 0; color: #555;">${device.machineType || 'N/A'}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #333;">Machine For:</td>
                <td style="padding: 10px 0; color: #555;">${device.machineFor || 'N/A'}</td>
              </tr>
            </table>
          </div>

          <div style="background-color: #e8f5e9; padding: 20px; border-radius: 8px; margin: 30px 0;">
            <p style="font-size: 14px; color: #2e7d32; margin: 0;">
              <strong>Action Required:</strong> Please review this request and take appropriate action. 
              If approved, use the admin panel to delete the device permanently.
            </p>
          </div>

          <p style="font-size: 14px; color: #888; margin-top: 30px; text-align: center;">
            This email was sent automatically by the Ezattain system.
          </p>
        </div>
      </body>
      </html>
    `;

    try {
      await this.emailService.sendEmail({
        to: supportEmail,
        subject: emailSubject,
        html: emailHtml,
      });
      this.logger.log(`Delete request email sent for device: ${series}`);
    } catch (emailError) {
      this.logger.error(`Failed to send delete request email: ${emailError.message}`);
      // Still return success - the request was logged
    }

    return {
      message: 'Device deletion request submitted successfully. Support team will review your request.',
      requestDetails: {
        deviceSeries: device.series,
        deviceName: device.name,
        facilityName: facility.name,
        customerId: facility.customerId,
        requestedAt: new Date().toISOString(),
      },
    };
  }
}

