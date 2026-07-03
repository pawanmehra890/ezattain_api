import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DeviceModelName } from "./entities/device-model-name.entity";
import { CreateDeviceModelNameDto } from "./dto/create-device-model-name.dto";

@Injectable()
export class DeviceModelNamesService {
  constructor(
    @InjectRepository(DeviceModelName)
    private readonly deviceModelNameRepo: Repository<DeviceModelName>,
  ) {}

  async findAllActive(): Promise<{
    statusCode: number;
    message: string;
    data: DeviceModelName[];
  }> {
    const data = await this.deviceModelNameRepo.find({
      where: { isActive: true },
      order: { sortOrder: "ASC", name: "ASC" },
    });

    return {
      statusCode: 200,
      message: "Device model names fetched successfully",
      data,
    };
  }

  async create(
    dto: CreateDeviceModelNameDto,
  ): Promise<{ statusCode: number; message: string; data: DeviceModelName }> {
    const normalizedName = dto.name.trim();
    if (!normalizedName) {
      throw new BadRequestException("Model name is required");
    }

    const existing = await this.deviceModelNameRepo
      .createQueryBuilder("dm")
      .where("LOWER(TRIM(dm.name)) = LOWER(:name)", { name: normalizedName })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        "A device model with this name already exists",
      );
    }

    const saved = await this.deviceModelNameRepo.save(
      this.deviceModelNameRepo.create({
        name: normalizedName,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      }),
    );

    return {
      statusCode: 201,
      message: "Device model name created successfully",
      data: saved,
    };
  }

  async findById(id: string): Promise<DeviceModelName> {
    const record = await this.deviceModelNameRepo.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException("Device model name not found");
    }
    return record;
  }
}
