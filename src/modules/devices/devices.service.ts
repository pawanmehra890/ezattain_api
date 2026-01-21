import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Device, DeviceDocument } from './entities/device.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { ApiSyncLog, ApiSyncLogDocument } from '../../common/entities/api-sync-log.entity';
import { AddDeviceDto } from './dto/add-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);
  private readonly RATE_LIMIT_MS = 2 * 60 * 1000; // 2 minutes

  constructor(
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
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
          message: `Please wait ${remainingSeconds} seconds before making another ${module} API call. Last call was ${Math.floor(timeDiff / 1000)} seconds ago.`,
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
  async addDevice(addDeviceDto: AddDeviceDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required to create a device');
    }

    // Check rate limit before calling live server API
    await this.checkRateLimit('DEVICES', shelterId);

    // Get shelter to retrieve token and customerId
    const shelter = await this.shelterModel.findById(shelterId).exec();
    if (!shelter) {
      throw new BadRequestException(`Shelter with ID ${shelterId} not found`);
    }

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    // Use shelter's token/customerId or fallback to config
    const apiToken = shelter.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = shelter.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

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
            shelterId: new Types.ObjectId(shelterId),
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
          shelterId: new Types.ObjectId(shelterId),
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
      // Convert shelterId to ObjectId for proper storage and querying
      const shelterObjectId = new Types.ObjectId(shelterId);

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
        shelterId: shelterObjectId, // Set shelterId as ObjectId from token
      };

      // Check if device already exists within the same shelter
      const existing = await this.deviceModel.findOne({
        series: deviceData.series,
        shelterId: shelterObjectId,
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
        // Enrich with shelter name
        const [enrichedDevice] = await this.enrichWithShelterName([updated.toObject()]);
        return {
          message: 'Device added to external API and updated in local database',
          externalApiResponse: response.data,
          localDevice: enrichedDevice,
        };
      } else {
        // Create new device
        const created = await this.deviceModel.create(deviceData);
        this.logger.log(`Device created in local database: ${deviceData.name}`);
        // Enrich with shelter name
        const [enrichedDevice] = await this.enrichWithShelterName([created.toObject()]);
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
            shelterId: new Types.ObjectId(shelterId),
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

  // Get all devices with shelter name - optional shelterId filter for admin
  async findAll(shelterId?: string) {
    const query: any = {};
    if (shelterId) {
      // Handle both ObjectId and string formats
      if (Types.ObjectId.isValid(shelterId)) {
        query.shelterId = new Types.ObjectId(shelterId);
      } else {
        query.shelterId = shelterId;
      }
    }
    const devices = await this.deviceModel.find(query).sort({ name: 1 }).lean().exec();
    return this.enrichWithShelterName(devices);
  }

  // Get all devices for a shelter with shelter name
  async findByShelter(shelterId: string) {
    // Try both ObjectId and string formats to ensure we find all devices
    // Mongoose should handle both, but we'll be explicit
    let shelterObjectId: Types.ObjectId;
    try {
      shelterObjectId = new Types.ObjectId(shelterId);
    } catch (error) {
      this.logger.error(`Invalid shelterId format: ${shelterId}`);
      throw new BadRequestException(`Invalid shelter ID format: ${shelterId}`);
    }

    this.logger.log(`Querying devices for shelter: ${shelterId} (ObjectId: ${shelterObjectId.toString()})`);

    // Query with $or to match both ObjectId and string formats (for backward compatibility)
    // This handles cases where some devices might have string shelterId and others have ObjectId
    const query = {
      $or: [
        { shelterId: shelterObjectId },
        { shelterId: shelterId }, // Also match string format
        { shelterId: shelterObjectId.toString() } // Match string representation of ObjectId
      ]
    };
    this.logger.log(`Query filter: ${JSON.stringify(query)}`);

    const devices = await this.deviceModel.find(query).sort({ name: 1 }).lean().exec();

    this.logger.log(`Found ${devices.length} devices for shelter ${shelterId}`);

    // Log all device series and shelterIds for debugging
    if (devices.length > 0) {
      devices.forEach((device, index) => {
        const deviceShelterId = device.shelterId?.toString ? device.shelterId.toString() : String(device.shelterId);
        const shelterIdType = device.shelterId instanceof Types.ObjectId ? 'ObjectId' : typeof device.shelterId;
        this.logger.log(`Device ${index + 1}: series=${device.series}, shelterId=${deviceShelterId} (${shelterIdType}), name=${device.name}`);
      });
    } else {
      // Debug: Check what devices exist in the database for this shelter
      this.logger.warn(`No devices found with $or query. Checking all devices in database...`);

      // Try to find devices with raw query to see what's actually stored
      const allDevices = await this.deviceModel.find({}).select('series shelterId name').lean().exec();
      this.logger.log(`Total devices in database: ${allDevices.length}`);

      // Check devices that might match this shelterId (in any format)
      const matchingDevices = allDevices.filter(device => {
        const deviceShelterId = device.shelterId?.toString ? device.shelterId.toString() : String(device.shelterId);
        return deviceShelterId === shelterId ||
          deviceShelterId === shelterObjectId.toString() ||
          (device.shelterId instanceof Types.ObjectId && device.shelterId.equals(shelterObjectId));
      });

      this.logger.log(`Found ${matchingDevices.length} devices that might match shelter ${shelterId} (checking all formats):`);
      matchingDevices.forEach((device, index) => {
        const deviceShelterId = device.shelterId?.toString ? device.shelterId.toString() : String(device.shelterId);
        const shelterIdType = device.shelterId instanceof Types.ObjectId ? 'ObjectId' : typeof device.shelterId;
        this.logger.log(`  Matching Device ${index + 1}: series=${device.series}, shelterId=${deviceShelterId} (${shelterIdType}), name=${device.name}`);
      });

      // Also show first 10 devices regardless of shelter
      this.logger.log(`First 10 devices in database (all shelters):`);
      allDevices.slice(0, 10).forEach((device, index) => {
        const deviceShelterId = device.shelterId?.toString ? device.shelterId.toString() : String(device.shelterId);
        const shelterIdType = device.shelterId instanceof Types.ObjectId ? 'ObjectId' : typeof device.shelterId;
        this.logger.log(`  Device ${index + 1}: series=${device.series}, shelterId=${deviceShelterId} (${shelterIdType}), name=${device.name}`);
      });
    }

    return this.enrichWithShelterName(devices);
  }

  /**
   * Enrich devices with shelter name
   */
  private async enrichWithShelterName(devices: any[]) {
    if (!devices || devices.length === 0) {
      return devices;
    }

    // Get all unique shelterIds
    const shelterIds = [...new Set(devices.map(d => d.shelterId).filter((id): id is any => !!id))];

    // Fetch shelters
    const shelters = shelterIds.length > 0
      ? await this.shelterModel.find({ _id: { $in: shelterIds } }).select('_id name').lean().exec()
      : [];

    // Create map of shelterId -> shelterName
    const shelterMap = new Map<string, string>();
    shelters.forEach(s => shelterMap.set(s._id.toString(), s.name));

    // Add shelterName to each device
    return devices.map(device => ({
      ...device,
      shelterName: device.shelterId ? shelterMap.get(device.shelterId.toString()) || null : null,
    }));
  }

  // Get device by series (within shelter) with shelter name
  async findBySeries(series: string, shelterId?: string) {
    const query: any = { series };
    if (shelterId) {
      // Convert string shelterId to ObjectId for proper query matching
      query.shelterId = new Types.ObjectId(shelterId);
    }
    const device = await this.deviceModel.findOne(query).lean().exec();
    if (!device) {
      return null;
    }
    const [enriched] = await this.enrichWithShelterName([device]);
    return enriched;
  }

  // Check device online status
  async checkDeviceStatus(series: string, shelterId?: string) {
    // Check rate limit before calling live server API
    await this.checkRateLimit('DEVICES', shelterId);

    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';

    // Get token and customerId from shelter if shelterId provided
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
      // Try to find shelter by device series
      const device = await this.deviceModel.findOne({ series }).exec();
      if (device && device.shelterId) {
        const shelter = await this.shelterModel.findById(device.shelterId).exec();
        if (shelter) {
          apiToken = shelter.token || this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
          customerId = shelter.customerId || this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';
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
            shelterId: shelterId ? new Types.ObjectId(shelterId) : undefined,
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
          shelterId: shelterId ? new Types.ObjectId(shelterId) : undefined,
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
            shelterId: shelterId ? new Types.ObjectId(shelterId) : undefined,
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

    // Validate new shelter exists if shelterId is being updated
    const newShelterId = updateDeviceDto.shelterId ? new Types.ObjectId(updateDeviceDto.shelterId) : device.shelterId;
    if (updateDeviceDto.shelterId) {
      const shelter = await this.shelterModel.findById(updateDeviceDto.shelterId).exec();
      if (!shelter) {
        throw new BadRequestException(`Shelter with ID ${updateDeviceDto.shelterId} not found`);
      }
      this.logger.log(`Updating device ${series} to shelter: ${shelter.name} (${shelter.code})`);
    }

    // If series is being updated, check if new series already exists in the target shelter
    // Use new shelterId if provided, otherwise use current shelterId
    if (updateDeviceDto.series && updateDeviceDto.series !== series) {
      const newSeries = updateDeviceDto.series.trim();
      const existingDevice = await this.deviceModel.findOne({
        series: newSeries,
        shelterId: newShelterId // Check in the target shelter (new or current)
      }).exec();

      if (existingDevice && existingDevice._id.toString() !== device._id.toString()) {
        throw new BadRequestException(`Device with series ${newSeries} already exists in the target shelter`);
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
    if (updateDeviceDto.shelterId !== undefined) {
      // Convert string to ObjectId if provided
      const newShelterObjectId = new Types.ObjectId(updateDeviceDto.shelterId);
      updateData.shelterId = newShelterObjectId;
      this.logger.log(`Updating device ${series} shelterId from ${device.shelterId.toString()} to ${newShelterObjectId.toString()}`);
    }

    // Log update data (convert ObjectId to string for logging)
    const updateDataForLog = { ...updateData };
    if (updateDataForLog.shelterId) {
      updateDataForLog.shelterId = updateDataForLog.shelterId.toString();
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
    this.logger.log(`Device updated - Old shelterId: ${device.shelterId.toString()}, New shelterId: ${verifiedDevice.shelterId.toString()}`);

    const shelterUpdated = updateDeviceDto.shelterId && updateDeviceDto.shelterId.toString() !== device.shelterId.toString();
    const seriesUpdated = updateDeviceDto.series && updateDeviceDto.series !== series;

    this.logger.log(`Device updated by admin: ${series} -> ${verifiedDevice.series} (${verifiedDevice.name})${shelterUpdated ? `, moved to shelter ${updateDeviceDto.shelterId}` : ''}`);

    // Verify device can be found in new shelter using the same query that findByShelter uses
    if (shelterUpdated && updateDeviceDto.shelterId) {
      const newShelterObjectId = new Types.ObjectId(updateDeviceDto.shelterId);
      const verifyDevice = await this.deviceModel.findOne({
        _id: device._id,
        shelterId: newShelterObjectId
      }).lean().exec();
      this.logger.log(`Verification: Device found in new shelter (${updateDeviceDto.shelterId}): ${verifyDevice ? 'YES' : 'NO'}`);

      if (!verifyDevice) {
        this.logger.error(`CRITICAL: Device ${series} was updated but cannot be found in new shelter ${updateDeviceDto.shelterId}`);
        this.logger.error(`Device shelterId in DB: ${verifiedDevice.shelterId}, Type: ${verifiedDevice.shelterId?.constructor?.name}`);
        this.logger.error(`Query shelterId: ${newShelterObjectId.toString()}, Type: ObjectId`);
      }
    }

    // Use verifiedDevice instead of updated for response
    const deviceForResponse = verifiedDevice;

    // Enrich with shelter name
    const [enrichedDevice] = await this.enrichWithShelterName([deviceForResponse]);

    return {
      message: 'Device updated successfully',
      device: enrichedDevice,
      seriesUpdated: seriesUpdated,
      shelterUpdated: shelterUpdated,
      oldSeries: series,
      newSeries: deviceForResponse.series,
      oldShelterId: device.shelterId.toString(),
      newShelterId: deviceForResponse.shelterId.toString(),
    };
  }
}

