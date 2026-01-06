import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Device, DeviceDocument } from './entities/device.entity';
import { AddDeviceDto } from './dto/add-device.dto';
import { UpdateDeviceDto } from './dto/update-device.dto';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) { }

  // Add device to external API and local database
  async addDevice(addDeviceDto: AddDeviceDto, shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required to create a device');
    }
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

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
    this.logger.log(`🔗 Calling API URL: ${baseUrl}/addDevice`);

    try {
      // Call external API
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/addDevice`, requestBody)
      );

      if (response.data.result !== 200) {
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
      }

      this.logger.log(`Device successfully added to external API: ${response.data.msg || 'Success'}`);

      // Save to local database (location, machineType, and machineFor are only for local DB, not sent to external API)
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
        shelterId: shelterId, // Set shelterId from token
      };

      // Check if device already exists within the same shelter
      const existing = await this.deviceModel.findOne({ 
        series: deviceData.series,
        shelterId: shelterId,
      });
      if (existing) {
        // Update existing device
        const updated = await this.deviceModel.findByIdAndUpdate(existing._id, deviceData, {
          new: true,
        });
        this.logger.log(`Device updated in local database: ${deviceData.name}`);
        return {
          message: 'Device added to external API and updated in local database',
          externalApiResponse: response.data,
          localDevice: updated,
        };
      } else {
        // Create new device
        const created = await this.deviceModel.create(deviceData);
        this.logger.log(`Device created in local database: ${deviceData.name}`);
        return {
          message: 'Device added to external API and saved to local database',
          externalApiResponse: response.data,
          localDevice: created,
        };
      }
    } catch (error) {
      this.logger.error(`Error adding device: ${error.message}`, error.stack);
      throw error;
    }
  }

  // Get all devices
  async findAll() {
    return this.deviceModel.find().sort({ name: 1 }).exec();
  }

  // Get all devices for a shelter
  async findByShelter(shelterId: string) {
    return this.deviceModel.find({ shelterId }).sort({ name: 1 }).exec();
  }

  // Get device by series (within shelter)
  async findBySeries(series: string, shelterId?: string) {
    const query: any = { series };
    if (shelterId) {
      query.shelterId = shelterId; // Filter by shelter if provided
    }
    return this.deviceModel.findOne(query).exec();
  }

  // Check device online status
  async checkDeviceStatus(series: string) {
    const baseUrl = this.configService.get<string>('YUNATT_BASE_URL') || 'https://global.yunatt.com/api/v2';
    const apiToken = this.configService.get<string>('YUNATT_API_TOKEN') || 'b90fe4ac-3ad3-4141-96b3-3c064b6fd021';
    const customerId = this.configService.get<string>('YUNATT_CUSTOMER_ID') || '9085';

    // Validate customer ID
    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0) {
      throw new Error(`Invalid customer ID: ${customerId}. Please check YUNATT_CUSTOMER_ID configuration.`);
    }

    // Build URL with query parameters
    const url = `${baseUrl}/getDeviceOnlineStatus?apiToken=${apiToken}&cusId=${cusIdValue}&series=${series}`;

    this.logger.log(`Checking device online status: ${series}`);
    this.logger.log(`🔗 Calling API URL: ${url}`);

    try {
      const response = await firstValueFrom(
        this.httpService.get(url)
      );

      if (response.data.result !== 200) {
        throw new Error(`External API error: ${response.data.msg || 'Unknown error'} (errCode: ${response.data.errCode})`);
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

    // If series is being updated, check if new series already exists
    if (updateDeviceDto.series && updateDeviceDto.series !== series) {
      const newSeries = updateDeviceDto.series.trim();
      const existingDevice = await this.deviceModel.findOne({ 
        series: newSeries,
        shelterId: device.shelterId 
      }).exec();
      
      if (existingDevice && existingDevice._id.toString() !== device._id.toString()) {
        throw new BadRequestException(`Device with series ${newSeries} already exists in this shelter`);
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
      updateData.shelterId = new Types.ObjectId(updateDeviceDto.shelterId);
    }

    // Update device
    const updated = await this.deviceModel.findByIdAndUpdate(
      device._id,
      updateData,
      { new: true, runValidators: true }
    ).exec();

    if (!updated) {
      throw new BadRequestException(`Failed to update device with series ${series}`);
    }

    this.logger.log(`Device updated by admin: ${series} -> ${updated.series} (${updated.name})`);

    return {
      message: 'Device updated successfully',
      device: updated,
      seriesUpdated: updateDeviceDto.series && updateDeviceDto.series !== series,
      oldSeries: series,
      newSeries: updated.series,
    };
  }
}

