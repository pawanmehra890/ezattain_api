import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { firstValueFrom } from "rxjs";
import { Device } from "./entities/device.entity";
import { DeviceDeleteLog } from "./entities/device-delete-log.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { AddDeviceDto } from "./dto/add-device.dto";
import { UpdateDeviceDto } from "./dto/update-device.dto";
import { EmailService } from "../email/email.service";
import { PlanLimitsService } from "../member-plans/plan-limits.service";
import {
  parseRequestPayload,
  trimResponseBody,
} from "../../common/services/yunatt-logger.service";
import {
  CompanyListScope,
  applyShelterLinkedCompanyScopeToQueryBuilder,
} from "../../common/utils/company-scope.utils";
import { AdminNotificationsService } from "../admin-notifications/admin-notifications.service";

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000;

  constructor(
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(DeviceDeleteLog)
    private deviceDeleteLogRepo: Repository<DeviceDeleteLog>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(ApiSyncLog)
    private apiSyncLogRepo: Repository<ApiSyncLog>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly planLimitsService: PlanLimitsService,
    private readonly adminNotificationsService: AdminNotificationsService,
  ) {}

  private applyDeleteRequestFilter(
    qb: ReturnType<typeof this.deviceRepo.createQueryBuilder>,
  ) {
    qb.andWhere("d.delete_request = 1");
  }

  private async checkRateLimit(
    module: string,
    shelterId?: string,
  ): Promise<void> {
    const qb = this.apiSyncLogRepo
      .createQueryBuilder("log")
      .where("log.module = :module", { module })
      .orderBy("log.createdAt", "DESC")
      .limit(1);
    if (shelterId) qb.andWhere("log.shelterId = :shelterId", { shelterId });
    const lastLog = await qb.getOne();
    if (lastLog) {
      const timeDiff = Date.now() - new Date(lastLog.createdAt).getTime();
      if (timeDiff < this.RATE_LIMIT_MS) {
        const remainingSeconds = Math.ceil(
          (this.RATE_LIMIT_MS - timeDiff) / 1000,
        );
        throw new BadRequestException({
          message: `Previous request in queue, please wait ${Math.ceil(remainingSeconds / 60)} min`,
          error: "Rate Limit",
          remainingSeconds,
          module,
        });
      }
    }
  }

  private async logSync(data: Partial<ApiSyncLog> & { module: string }) {
    try {
      await this.apiSyncLogRepo.save(this.apiSyncLogRepo.create(data));
    } catch (e) {
      this.logger.error(`Failed to save sync log: ${e.message}`);
    }
  }

  private async enrichWithShelterName(devices: any[]) {
    if (!devices?.length) return devices;
    const shelterIds = [
      ...new Set(devices.map((d) => d.shelterId).filter(Boolean)),
    ];
    const shelters =
      shelterIds.length > 0
        ? await this.shelterRepo
            .createQueryBuilder("s")
            .select(["s.id", "s.name", "s.code"])
            .where("s.id IN (:...ids)", { ids: shelterIds })
            .getMany()
        : [];
    const shelterMap = new Map(
      shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
    );
    return devices.map((d) => {
      const shelter = d.shelterId ? shelterMap.get(d.shelterId) : null;
      return {
        ...d,
        shelterName: shelter?.name ?? null,
        shelterCode: shelter?.code ?? null,
      };
    });
  }

  async addDevice(
    addDeviceDto: AddDeviceDto,
    shelterId: string,
    companyId?: string,
  ) {
    if (!shelterId) throw new BadRequestException("Shelter ID is required");

    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new BadRequestException(`Shelter ${shelterId} not found`);

    const baseUrl =
      this.configService.get<string>("YUNATT_BASE_URL") ||
      "https://global.yunatt.com/api/v2";
    const apiToken =
      shelter.token ||
      this.configService.get<string>("YUNATT_API_TOKEN") ||
      "b90fe4ac-3ad3-4141-96b3-3c064b6fd021";
    const customerId =
      shelter.customerId ||
      this.configService.get<string>("YUNATT_CUSTOMER_ID") ||
      "9085";

    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      series: addDeviceDto.series,
      type: addDeviceDto.type,
      name: addDeviceDto.name,
      departmentIds: addDeviceDto.departmentIds,
      modelname: addDeviceDto.modelname || "",
    };
    const deviceCompanyId = companyId || shelter.companyId || undefined;
    const startTime = Date.now();

    const existingInDb = await this.deviceRepo.findOne({
      where: { series: addDeviceDto.series.trim(), shelterId },
    });

    try {
      const response = await firstValueFrom(
        this.httpService.post(`${baseUrl}/addDevice`, requestBody),
      );
      const endTime = Date.now();

      if (response.data.errCode === 400001) {
        await this.logSync({
          shelterId,
          companyId: deviceCompanyId,
          url: `${baseUrl}/addDevice`,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs: endTime - startTime,
          status: "FAILURE",
          statusCode: response.data.result,
          errorMessage: response.data.msg,
          module: "DEVICES",
          requestPayload: requestBody,
          responseBody: trimResponseBody(response.data),
        });

        if (existingInDb) {
          throw new BadRequestException({
            message: "This device already exists in the system.",
            conflictCase: 1,
          });
        } else {
          throw new BadRequestException({
            message:
              "This device exists in the device network but is not registered here. Please contact your administrator.",
            conflictCase: 2,
          });
        }
      }

      if (response.data.result !== 200) {
        await this.logSync({
          shelterId,
          companyId: deviceCompanyId,
          url: `${baseUrl}/addDevice`,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs: endTime - startTime,
          status: "FAILURE",
          statusCode: response.data.result,
          errorMessage: response.data.msg,
          module: "DEVICES",
          requestPayload: requestBody,
          responseBody: trimResponseBody(response.data),
        });

        if (existingInDb) {
          throw new BadRequestException({
            message:
              "This device is registered in our system but was not found in the device network. Please contact your administrator.",
            conflictCase: 3,
          });
        }
        throw new Error(
          `External API error: ${response.data.msg} (errCode: ${response.data.errCode})`,
        );
      }

      await this.logSync({
        shelterId,
        companyId: deviceCompanyId,
        url: `${baseUrl}/addDevice`,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        durationMs: endTime - startTime,
        status: "SUCCESS",
        statusCode: 200,
        module: "DEVICES",
        requestPayload: requestBody,
        responseBody: trimResponseBody(response.data),
      });

      const resolvedCompanyId = companyId || shelter.companyId || undefined;
      if (resolvedCompanyId && !existingInDb) {
        await this.planLimitsService.assertCanAdd(resolvedCompanyId, "devices");
      }
      const deviceData = {
        series: addDeviceDto.series,
        type: addDeviceDto.type,
        name: addDeviceDto.name,
        departmentIds: addDeviceDto.departmentIds,
        modelname: addDeviceDto.modelname,
        location: addDeviceDto.location,
        machineType: addDeviceDto.machineType,
        machineFor: addDeviceDto.machineFor,
        customerId: parseInt(customerId, 10),
        shelterId,
        deleteRequest: 0,
        ...(resolvedCompanyId ? { companyId: resolvedCompanyId } : {}),
      };

      let localDevice: any;
      if (existingInDb) {
        Object.assign(existingInDb, deviceData);
        localDevice = await this.deviceRepo.save(existingInDb);
      } else {
        localDevice = await this.deviceRepo.save(
          this.deviceRepo.create(deviceData),
        );
      }

      const [enriched] = await this.enrichWithShelterName([localDevice]);
      return {
        message: existingInDb
          ? "Device updated in local database"
          : "Device saved to local database",
        externalApiResponse: response.data,
        localDevice: enriched,
      };
    } catch (error) {
      if (!(error instanceof BadRequestException)) {
        await this.logSync({
          shelterId,
          companyId: deviceCompanyId,
          url: `${baseUrl}/addDevice`,
          startTime: new Date(startTime),
          endTime: new Date(),
          durationMs: Date.now() - startTime,
          status: "FAILURE",
          errorMessage: error.message,
          module: "DEVICES",
          requestPayload: requestBody,
        });
      }
      throw error;
    }
  }

  async findAll(
    shelterId?: string,
    page: number = 1,
    limit: number = 15,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "ASC",
  ) {
    return this.findAllScoped(
      shelterId ? { shelterId } : {},
      page,
      limit,
      sortBy,
      sortOrder,
    );
  }

  async findAllScoped(
    scope: CompanyListScope = {},
    page: number = 1,
    limit: number = 15,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "ASC",
  ) {
    const DEV_SORT_COLS: Record<string, string> = {
      name: "d.name",
      series: "d.series",
      machineType: "d.machineType",
      location: "d.location",
      createdAt: "d.createdAt",
    };
    const qb = this.deviceRepo.createQueryBuilder("d");
    applyShelterLinkedCompanyScopeToQueryBuilder(qb, "d", scope);
    qb.orderBy(DEV_SORT_COLS[sortBy || ""] || "d.name", sortOrder)
      .skip((page - 1) * limit)
      .take(limit);
    const [devices, total] = await qb.getManyAndCount();
    const enriched = await this.enrichWithShelterName(devices);
    return {
      statusCode: 200,
      message: "Devices fetched successfully",
      data: enriched,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByShelter(
    shelterId: string,
    page: number = 1,
    limit: number = 15,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "ASC",
  ) {
    const DEV_SORT_COLS: Record<string, string> = {
      name: "name",
      series: "series",
      machineType: "machineType",
      location: "location",
      createdAt: "createdAt",
    };
    const sortField = DEV_SORT_COLS[sortBy || ""] || "name";
    const [devices, total] = await this.deviceRepo.findAndCount({
      where: { shelterId },
      order: { [sortField]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    });
    const enriched = await this.enrichWithShelterName(devices);
    return {
      statusCode: 200,
      message: "Devices fetched successfully",
      data: enriched,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByCompany(
    companyId: string,
    page: number = 1,
    limit: number = 15,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "ASC",
    shelterId?: string,
  ) {
    const DEV_SORT_COLS: Record<string, string> = {
      name: "name",
      series: "series",
      machineType: "machineType",
      location: "location",
      createdAt: "createdAt",
    };
    const sortField = DEV_SORT_COLS[sortBy || ""] || "name";
    const where: any = { companyId };
    if (shelterId) where.shelterId = shelterId;
    const [devices, total] = await this.deviceRepo.findAndCount({
      where,
      order: { [sortField]: sortOrder },
      skip: (page - 1) * limit,
      take: limit,
    });
    const enriched = await this.enrichWithShelterName(devices);
    return {
      statusCode: 200,
      message: "Devices fetched successfully",
      data: enriched,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findBySeries(series: string, shelterId?: string) {
    const where: any = { series };
    if (shelterId) where.shelterId = shelterId;
    const device = await this.deviceRepo.findOne({ where });
    if (!device) return null;
    const [enriched] = await this.enrichWithShelterName([device]);
    return enriched;
  }

  async checkDeviceStatus(series: string, shelterId?: string) {
    const baseUrl =
      this.configService.get<string>("YUNATT_BASE_URL") ||
      "https://global.yunatt.com/api/v2";
    let apiToken =
      this.configService.get<string>("YUNATT_API_TOKEN") ||
      "b90fe4ac-3ad3-4141-96b3-3c064b6fd021";
    let customerId =
      this.configService.get<string>("YUNATT_CUSTOMER_ID") || "9085";
    let deviceCompanyId: string | undefined;

    if (shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });
      if (shelter?.token) apiToken = shelter.token;
      if (shelter?.customerId) customerId = shelter.customerId;
      deviceCompanyId = shelter?.companyId;
    }

    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue) || cusIdValue <= 0)
      throw new Error(`Invalid customer ID: ${customerId}`);

    const url = `${baseUrl}/getDeviceOnlineStatus?apiToken=${apiToken}&cusId=${cusIdValue}&series=${series}`;
    const startTime = Date.now();
    try {
      const response = await firstValueFrom(this.httpService.get(url));
      const endTime = Date.now();
      if (response.data.result !== 200) {
        await this.logSync({
          shelterId,
          companyId: deviceCompanyId,
          url,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs: endTime - startTime,
          status: "FAILURE",
          statusCode: response.data.result,
          errorMessage: response.data.msg,
          module: "DEVICES",
          requestPayload: parseRequestPayload(url),
          responseBody: trimResponseBody(response.data),
        });
        throw new Error(`External API error: ${response.data.msg}`);
      }
      await this.logSync({
        shelterId,
        companyId: deviceCompanyId,
        url,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        durationMs: endTime - startTime,
        status: "SUCCESS",
        statusCode: 200,
        module: "DEVICES",
        requestPayload: parseRequestPayload(url),
        responseBody: trimResponseBody(response.data),
      });
      return {
        message: "Device status retrieved successfully",
        data: {
          series: response.data.data?.series || series,
          name: response.data.data?.name || "Unknown",
          status: response.data.data?.status || 0,
          statusText: response.data.data?.status === 1 ? "Online" : "Offline",
        },
        externalApiResponse: response.data,
      };
    } catch (error) {
      if (!error.message.startsWith("External API error"))
        await this.logSync({
          shelterId,
          companyId: deviceCompanyId,
          url,
          startTime: new Date(startTime),
          endTime: new Date(),
          durationMs: Date.now() - startTime,
          status: "FAILURE",
          errorMessage: error.message,
          module: "DEVICES",
          requestPayload: parseRequestPayload(url),
        });
      throw error;
    }
  }

  async updateDevice(series: string, updateDeviceDto: UpdateDeviceDto) {
    const device = await this.deviceRepo.findOne({ where: { series } });
    if (!device)
      throw new BadRequestException(`Device with series ${series} not found`);

    if (updateDeviceDto.shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: updateDeviceDto.shelterId },
      });
      if (!shelter)
        throw new BadRequestException(
          `Shelter ${updateDeviceDto.shelterId} not found`,
        );
    }

    if (updateDeviceDto.series && updateDeviceDto.series !== series) {
      const newShelterId = updateDeviceDto.shelterId || device.shelterId;
      const dup = await this.deviceRepo.findOne({
        where: {
          series: updateDeviceDto.series.trim(),
          shelterId: newShelterId,
        },
      });
      if (dup && dup.id !== device.id)
        throw new BadRequestException(
          `Device with series ${updateDeviceDto.series} already exists in the target shelter`,
        );
    }

    const updateData: any = {};
    [
      "series",
      "name",
      "type",
      "departmentIds",
      "staffIds",
      "spstaffIds",
      "modelname",
      "ip",
      "remark",
      "location",
      "machineType",
      "machineFor",
      "shelterId",
    ].forEach((f) => {
      if ((updateDeviceDto as any)[f] !== undefined)
        updateData[f] = (updateDeviceDto as any)[f];
    });
    if (updateDeviceDto.series)
      updateData.series = updateDeviceDto.series.trim();

    Object.assign(device, updateData);
    const updated = await this.deviceRepo.save(device);
    const [enriched] = await this.enrichWithShelterName([updated]);
    return { message: "Device updated successfully", device: enriched };
  }

  async hardDeleteDevice(series: string, deletedBy: string) {
    if (!deletedBy)
      throw new BadRequestException("Deleted by user ID is required");

    const device = await this.deviceRepo.findOne({ where: { series } });
    if (!device)
      throw new NotFoundException(`Device with series ${series} not found`);

    let shelterName = "Unknown Shelter";
    if (device.shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: device.shelterId },
      });
      if (shelter) shelterName = shelter.name;
    }

    await this.deviceDeleteLogRepo.save(
      this.deviceDeleteLogRepo.create({
        series: device.series,
        type: device.type,
        name: device.name,
        departmentIds: device.departmentIds ?? [],
        modelname: device.modelname,
        customerId: device.customerId,
        location: device.location,
        machineType: device.machineType,
        machineFor: device.machineFor,
        shelterId: device.shelterId,
        companyId: device.companyId,
        deletedBy,
      }),
    );

    await this.deviceRepo.remove(device);
    this.logger.log(`Device ${series} deleted by admin ${deletedBy}`);

    return {
      message: "Device permanently deleted",
      deletedDevice: {
        series: device.series,
        name: device.name,
        shelterId: device.shelterId,
        shelterName,
        customerId: device.customerId,
      },
    };
  }

  async requestDeleteDevice(series: string, requestedBy: string) {
    if (!requestedBy)
      throw new BadRequestException("Requesting user ID is required");

    const device = await this.deviceRepo.findOne({ where: { series } });
    if (!device)
      throw new NotFoundException(
        `Device with series ${series} not found in your shelter`,
      );
    if (device.deleteRequest === 1) {
      throw new BadRequestException(
        "A delete request is already pending for this device",
      );
    }

    const shelter = await this.shelterRepo.findOne({
      where: { id: device.shelterId },
    });
    if (!shelter)
      throw new BadRequestException(`Shelter ${device.shelterId} not found`);

    device.deleteRequest = 1;
    await this.deviceRepo.save(device);

    try {
      await this.emailService.sendDeviceDeletionRequestEmail(
        shelter.name,
        shelter.code || "-",
        device.name,
        device.series,
        device.shelterId,
      );
    } catch (emailError) {
      this.logger.error(
        `Failed to send delete request email: ${emailError.message}`,
      );
    }

    await this.adminNotificationsService.notifyDeviceDeleteRequested({
      companyId: device.companyId || shelter.companyId,
      shelterId: device.shelterId,
      shelterName: shelter.name,
      deviceId: device.id,
      deviceName: device.name,
      deviceSeries: device.series,
    });

    return {
      message: "Device deletion request submitted successfully.",
      requestDetails: {
        deviceSeries: device.series,
        deviceName: device.name,
        shelterName: shelter.name,
        customerId: shelter.customerId,
        requestedAt: new Date().toISOString(),
      },
    };
  }

  async findDeleteRequests(
    page: number = 1,
    limit: number = 15,
    shelterId?: string,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    const DEV_SORT_COLS: Record<string, string> = {
      name: "d.name",
      series: "d.series",
      machineType: "d.machineType",
      location: "d.location",
      createdAt: "d.createdAt",
    };
    const qb = this.deviceRepo.createQueryBuilder("d");
    this.applyDeleteRequestFilter(qb);
    if (shelterId) qb.andWhere("d.shelterId = :shelterId", { shelterId });
    qb.orderBy(DEV_SORT_COLS[sortBy || ""] || "d.updatedAt", sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [devices, total] = await qb.getManyAndCount();
    const enriched = await this.enrichWithShelterName(devices);

    return {
      statusCode: 200,
      message: "Delete requests fetched successfully",
      data: enriched,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findDeletedDevices(
    page: number = 1,
    limit: number = 15,
    shelterId?: string,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    const LOG_SORT_COLS: Record<string, string> = {
      name: "l.name",
      series: "l.series",
      machineType: "l.machineType",
      location: "l.location",
      createdAt: "l.createdAt",
    };
    const qb = this.deviceDeleteLogRepo.createQueryBuilder("l");
    if (shelterId) qb.andWhere("l.shelterId = :shelterId", { shelterId });
    qb.orderBy(LOG_SORT_COLS[sortBy || ""] || "l.createdAt", sortOrder)
      .skip((page - 1) * limit)
      .take(limit);

    const [logs, total] = await qb.getManyAndCount();
    const enriched = await this.enrichWithShelterName(logs);

    return {
      statusCode: 200,
      message: "Deleted devices fetched successfully",
      data: enriched,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async approveDeleteRequest(deviceId: string, adminUserId: string) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, deleteRequest: 1 },
    });
    if (!device)
      throw new NotFoundException(
        "Delete request not found or already resolved",
      );
    return this.hardDeleteDevice(device.series, adminUserId);
  }

  async rejectDeleteRequest(deviceId: string, _adminUserId: string) {
    const device = await this.deviceRepo.findOne({
      where: { id: deviceId, deleteRequest: 1 },
    });
    if (!device)
      throw new NotFoundException(
        "Delete request not found or already resolved",
      );

    device.deleteRequest = 0;
    await this.deviceRepo.save(device);

    return { message: "Delete request rejected", series: device.series };
  }
}
