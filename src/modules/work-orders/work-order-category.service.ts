import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, In, FindOptionsWhere } from "typeorm";
import { WorkOrderCategory } from "./entities/work-order-category.entity";
import { CreateWorkOrderCategoryDto } from "./dto/create-work-order-category.dto";
import { UpdateWorkOrderCategoryDto } from "./dto/update-work-order-category.dto";
import {
  CompanyListScope,
  mergeCompanyScopeWhere,
} from "../../common/utils/company-scope.utils";
import { Shelter } from "../shelters/entities/shelter.entity";

@Injectable()
export class WorkOrderCategoryService {
  private readonly logger = new Logger(WorkOrderCategoryService.name);

  constructor(
    @InjectRepository(WorkOrderCategory)
    private categoryRepo: Repository<WorkOrderCategory>,
    @InjectRepository(Shelter)
    private shelterRepo: Repository<Shelter>,
  ) {}

  async create(
    createCategoryDto: CreateWorkOrderCategoryDto,
    shelterId: string,
    companyId?: string,
  ): Promise<any> {
    if (!shelterId)
      throw new BadRequestException("Valid shelter ID is required");
    const category = this.categoryRepo.create({
      name: createCategoryDto.name,
      description: createCategoryDto.description,
      isActive: createCategoryDto.isActive ?? true,
      shelterId,
      ...(companyId ? { companyId } : {}),
    });
    const saved = await this.categoryRepo.save(category);
    this.logger.log(
      `Work order category created: ${saved.id} for shelter ${shelterId}`,
    );
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
      select: ["code", "name"],
    });
    return {
      ...saved,
      shelterCode: shelter?.code ?? null,
      facilityName: shelter?.name ?? null,
      shelterName: shelter?.name ?? null,
    };
  }

  async findAll(scope: CompanyListScope = {}): Promise<any> {
    let data: WorkOrderCategory[];
    if (scope.companyId) {
      const qb = this.categoryRepo.createQueryBuilder("c");
      qb.where(
        '(c.company_id = :companyId OR c."shelterId" IN (SELECT s.id::text FROM shelters s WHERE s.company_id::text = :companyId AND s."isDeleted" = false))',
        { companyId: scope.companyId },
      );
      if (scope.shelterId) {
        qb.andWhere('c."shelterId" = :shelterId', {
          shelterId: scope.shelterId,
        });
      }
      qb.orderBy("c.createdAt", "DESC");
      data = await qb.getMany();
    } else {
      const where = scope.shelterId ? { shelterId: scope.shelterId } : {};
      data = await this.categoryRepo.find({
        where,
        order: { createdAt: "DESC" },
      });
    }

    const total = data.length;
    const active = data.filter((c) => c.isActive).length;

    const shelterIds = [
      ...new Set(data.map((c) => c.shelterId).filter(Boolean)),
    ];
    const shelters = shelterIds.length
      ? await this.shelterRepo.find({
          where: { id: In(shelterIds) },
          select: ["id", "name", "code"],
        })
      : [];
    const shelterMap = new Map(
      shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
    );

    const enrichedData = data.map((c) => {
      const shelter = c.shelterId ? shelterMap.get(c.shelterId) : null;
      return {
        ...c,
        shelterCode: shelter?.code ?? null,
        facilityName: shelter?.name ?? null,
        shelterName: shelter?.name ?? null,
      };
    });

    return { data: enrichedData, total, active, inactive: total - active };
  }

  async findActiveCategories(scope: CompanyListScope = {}): Promise<any[]> {
    let data: WorkOrderCategory[];
    if (scope.companyId) {
      const qb = this.categoryRepo.createQueryBuilder("c");
      qb.where('c."isActive" = :active', { active: true });
      qb.andWhere(
        '(c.company_id = :companyId OR c."shelterId" IN (SELECT s.id::text FROM shelters s WHERE s.company_id::text = :companyId AND s."isDeleted" = false))',
        { companyId: scope.companyId },
      );
      if (scope.shelterId) {
        qb.andWhere('c."shelterId" = :shelterId', {
          shelterId: scope.shelterId,
        });
      }
      qb.orderBy("c.name", "ASC");
      data = await qb.getMany();
    } else {
      const where = mergeCompanyScopeWhere({ isActive: true }, scope);
      data = await this.categoryRepo.find({
        where: where as FindOptionsWhere<WorkOrderCategory>,
        order: { name: "ASC" },
      });
    }

    const shelterIds = [
      ...new Set(data.map((c) => c.shelterId).filter(Boolean)),
    ];
    const shelters = shelterIds.length
      ? await this.shelterRepo.find({
          where: { id: In(shelterIds) },
          select: ["id", "name", "code"],
        })
      : [];
    const shelterMap = new Map(
      shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
    );

    return data.map((c) => {
      const shelter = c.shelterId ? shelterMap.get(c.shelterId) : null;
      return {
        ...c,
        shelterCode: shelter?.code ?? null,
        facilityName: shelter?.name ?? null,
        shelterName: shelter?.name ?? null,
      };
    });
  }

  async findOne(id: string, shelterId: string): Promise<any> {
    if (!shelterId)
      throw new BadRequestException("Valid shelter ID is required");
    const category = await this.categoryRepo.findOne({
      where: { id, shelterId },
    });
    if (!category)
      throw new NotFoundException(`Category with ID ${id} not found`);
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
      select: ["code", "name"],
    });
    return {
      ...category,
      shelterCode: shelter?.code ?? null,
      facilityName: shelter?.name ?? null,
      shelterName: shelter?.name ?? null,
    };
  }

  async update(
    id: string,
    updateCategoryDto: UpdateWorkOrderCategoryDto,
    shelterId: string,
  ): Promise<any> {
    if (!shelterId)
      throw new BadRequestException("Valid shelter ID is required");
    const category = await this.categoryRepo.findOne({
      where: { id, shelterId },
    });
    if (!category)
      throw new NotFoundException(`Category with ID ${id} not found`);
    if (updateCategoryDto.name !== undefined)
      category.name = updateCategoryDto.name;
    if (updateCategoryDto.description !== undefined)
      category.description = updateCategoryDto.description;
    if (updateCategoryDto.isActive !== undefined)
      category.isActive = updateCategoryDto.isActive;
    const updated = await this.categoryRepo.save(category);
    this.logger.log(`Work order category updated: ${id}`);
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
      select: ["code", "name"],
    });
    return {
      ...updated,
      shelterCode: shelter?.code ?? null,
      facilityName: shelter?.name ?? null,
      shelterName: shelter?.name ?? null,
    };
  }

  async remove(id: string, shelterId: string) {
    if (!shelterId)
      throw new BadRequestException("Valid shelter ID is required");
    const category = await this.categoryRepo.findOne({
      where: { id, shelterId },
    });
    if (!category)
      throw new NotFoundException(`Category with ID ${id} not found`);
    await this.categoryRepo.remove(category);
    this.logger.log(`Work order category deleted: ${id}`);
    return { message: "Category deleted successfully", id };
  }
}
