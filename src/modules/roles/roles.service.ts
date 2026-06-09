import {
  Injectable,
  NotFoundException,
  ConflictException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import { Role } from "./entities/role.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateRoleDto } from "./dto/create-role.dto";
import { UpdateRoleDto } from "./dto/update-role.dto";

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
  ) {}

  /**
   * Resolve a role by its name for a shelter/staff/team_member user. A user's customRole
   * may be defined either at the shelter level (shelter-created) or the company level
   * (company-created), so we search the shelter scope first and then fall back to the
   * shelter's owning company. Matching is case-insensitive.
   */
  async findRoleByNameForShelterUser(
    customRole: string,
    shelterId?: string,
  ): Promise<Role | null> {
    const target = customRole.trim().toLowerCase();
    if (!target) return null;

    if (shelterId) {
      const shelterRoles = await this.roleRepo.find({ where: { shelterId } });
      const shelterMatch = shelterRoles.find(
        (r) => r.name.toLowerCase() === target,
      );
      if (shelterMatch) return shelterMatch;

      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });
      if (shelter?.companyId) {
        const companyRoles = await this.roleRepo.find({
          where: { companyId: shelter.companyId },
        });
        const companyMatch = companyRoles.find(
          (r) => r.name.toLowerCase() === target,
        );
        if (companyMatch) return companyMatch;
      }
    }
    return null;
  }

  async create(
    dto: CreateRoleDto,
    shelterId?: string,
    companyId?: string,
  ): Promise<Role> {
    // Uniqueness check scoped to the same owner
    const existing = await this.roleRepo.findOne({
      where: companyId
        ? { name: dto.name, companyId }
        : { name: dto.name, shelterId: shelterId ?? IsNull() },
    });
    if (existing) {
      throw new ConflictException(
        `Role with name "${dto.name}" already exists`,
      );
    }
    const role = this.roleRepo.create({ ...dto, shelterId, companyId });
    return this.roleRepo.save(role);
  }

  async findAll(shelterId?: string, companyId?: string): Promise<Role[]> {
    if (companyId) {
      return this.roleRepo.find({
        where: { companyId },
        order: { createdAt: "DESC" },
      });
    }
    const where: any = shelterId ? { shelterId } : {};
    return this.roleRepo.find({ where, order: { createdAt: "DESC" } });
  }

  async findOne(
    id: string,
    shelterId?: string,
    companyId?: string,
  ): Promise<Role> {
    const where: any = { id };
    if (companyId) where.companyId = companyId;
    else if (shelterId) where.shelterId = shelterId;
    const role = await this.roleRepo.findOne({ where });
    if (!role) throw new NotFoundException(`Role with id "${id}" not found`);
    return role;
  }

  async update(
    id: string,
    dto: UpdateRoleDto,
    shelterId?: string,
    companyId?: string,
  ): Promise<Role> {
    const role = await this.findOne(id, shelterId, companyId);

    if (dto.name && dto.name !== role.name) {
      const existing = await this.roleRepo.findOne({
        where: companyId
          ? { name: dto.name, companyId }
          : { name: dto.name, shelterId: shelterId ?? IsNull() },
      });
      if (existing) {
        throw new ConflictException(
          `Role with name "${dto.name}" already exists`,
        );
      }
    }

    Object.assign(role, dto);
    return this.roleRepo.save(role);
  }

  async remove(
    id: string,
    shelterId?: string,
    companyId?: string,
  ): Promise<{ message: string }> {
    const role = await this.findOne(id, shelterId, companyId);
    await this.roleRepo.remove(role);
    return { message: `Role "${role.name}" deleted successfully` };
  }
}
