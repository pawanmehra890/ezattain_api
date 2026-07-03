import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { DepartmentName } from "./entities/department-name.entity";
import { CreateDepartmentNameDto } from "./dto/create-department-name.dto";

@Injectable()
export class DepartmentNamesService {
  constructor(
    @InjectRepository(DepartmentName)
    private readonly departmentNameRepo: Repository<DepartmentName>,
  ) {}

  async findAllActive(): Promise<{
    statusCode: number;
    message: string;
    data: DepartmentName[];
  }> {
    const data = await this.departmentNameRepo.find({
      where: { isActive: true },
      order: { sortOrder: "ASC", name: "ASC" },
    });

    return {
      statusCode: 200,
      message: "Department names fetched successfully",
      data,
    };
  }

  async create(
    dto: CreateDepartmentNameDto,
  ): Promise<{ statusCode: number; message: string; data: DepartmentName }> {
    const normalizedName = dto.name.trim();
    if (!normalizedName) {
      throw new BadRequestException("Department name is required");
    }

    const existing = await this.departmentNameRepo
      .createQueryBuilder("dn")
      .where("LOWER(TRIM(dn.name)) = LOWER(:name)", { name: normalizedName })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        "A department name with this label already exists",
      );
    }

    const saved = await this.departmentNameRepo.save(
      this.departmentNameRepo.create({
        name: normalizedName,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      }),
    );

    return {
      statusCode: 201,
      message: "Department name created successfully",
      data: saved,
    };
  }

  async findById(id: string): Promise<DepartmentName> {
    const record = await this.departmentNameRepo.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException("Department name not found");
    }
    return record;
  }
}
