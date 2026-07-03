import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, FindOptionsWhere } from "typeorm";
import { DepartmentMaster } from "./entities/department-master.entity";
import { CreateDepartmentMasterDto } from "./dto/create-department-master.dto";
import { UpdateDepartmentMasterDto } from "./dto/update-department-master.dto";

@Injectable()
export class DepartmentMasterService {
  constructor(
    @InjectRepository(DepartmentMaster)
    private readonly departmentMasterRepo: Repository<DepartmentMaster>,
  ) {}

  async create(dto: CreateDepartmentMasterDto): Promise<DepartmentMaster> {
    const normalizedTitle = dto.title.trim();
    if (!normalizedTitle) {
      throw new BadRequestException("Title is required");
    }

    const existing = await this.departmentMasterRepo
      .createQueryBuilder("dm")
      .where("LOWER(TRIM(dm.title)) = LOWER(:title)", {
        title: normalizedTitle,
      })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        "A department master with this title already exists",
      );
    }

    const departmentMaster = this.departmentMasterRepo.create({
      title: normalizedTitle,
      isActive: dto.isActive ?? true,
    });
    return this.departmentMasterRepo.save(departmentMaster);
  }

  async findAll(isActive?: boolean): Promise<DepartmentMaster[]> {
    const whereClause: FindOptionsWhere<DepartmentMaster> = {};
    if (isActive !== undefined) {
      whereClause.isActive = isActive;
    }
    return this.departmentMasterRepo.find({
      where: whereClause,
      order: { title: "ASC" },
    });
  }

  async findOne(id: string): Promise<DepartmentMaster> {
    const record = await this.departmentMasterRepo.findOne({ where: { id } });
    if (!record) {
      throw new NotFoundException(`Department master with ID ${id} not found`);
    }
    return record;
  }

  async update(
    id: string,
    dto: UpdateDepartmentMasterDto,
  ): Promise<DepartmentMaster> {
    const record = await this.findOne(id);
    const normalizedTitle = dto.title.trim();
    if (!normalizedTitle) {
      throw new BadRequestException("Title is required");
    }

    const existing = await this.departmentMasterRepo
      .createQueryBuilder("dm")
      .where("LOWER(TRIM(dm.title)) = LOWER(:title) AND dm.id != :id", {
        title: normalizedTitle,
        id,
      })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        "A department master with this title already exists",
      );
    }

    record.title = normalizedTitle;
    if (dto.isActive !== undefined) {
      record.isActive = dto.isActive;
    }
    return this.departmentMasterRepo.save(record);
  }

  async remove(id: string): Promise<{ message: string }> {
    const record = await this.findOne(id);
    await this.departmentMasterRepo.remove(record);
    return { message: "Department master deleted successfully" };
  }
}
