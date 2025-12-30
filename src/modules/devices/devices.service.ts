import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Device, DeviceDocument } from './entities/device.entity';
import { AddDeviceDto } from './dto/add-device.dto';

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);

  constructor(
    @InjectModel(Device.name) private deviceModel: Model<DeviceDocument>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  // Add device to external API and local database
  async addDevice(addDeviceDto: AddDeviceDto) {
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

      // Save to local database
      const deviceData = {
        series: addDeviceDto.series,
        type: addDeviceDto.type,
        name: addDeviceDto.name,
        departmentIds: addDeviceDto.departmentIds,
        modelname: addDeviceDto.modelname,
        customerId: parseInt(customerId, 10),
      };

      // Check if device already exists
      const existing = await this.deviceModel.findOne({ series: deviceData.series });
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

  // Get device by series
  async findBySeries(series: string) {
    return this.deviceModel.findOne({ series }).exec();
  }
}

