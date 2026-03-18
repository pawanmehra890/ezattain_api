import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Role } from './entities/role.entity';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
  ) {}

  async create(dto: CreateRoleDto, shelterId?: string): Promise<Role> {
    const existing = await this.roleRepo.findOne({
      where: { name: dto.name, shelterId: shelterId ?? IsNull() },
    });
    if (existing) {
      throw new ConflictException(`Role with name "${dto.name}" already exists`);
    }
    const role = this.roleRepo.create({ ...dto, shelterId });
    return this.roleRepo.save(role);
  }

  async findAll(shelterId?: string): Promise<Role[]> {
    const where: any = shelterId ? { shelterId } : {};
    return this.roleRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string, shelterId?: string): Promise<Role> {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    const role = await this.roleRepo.findOne({ where });
    if (!role) throw new NotFoundException(`Role with id "${id}" not found`);
    return role;
  }

  async update(id: string, dto: UpdateRoleDto, shelterId?: string): Promise<Role> {
    const role = await this.findOne(id, shelterId);

    if (dto.name && dto.name !== role.name) {
      const existing = await this.roleRepo.findOne({
        where: { name: dto.name, shelterId: shelterId ?? IsNull() },
      });
      if (existing) {
        throw new ConflictException(`Role with name "${dto.name}" already exists`);
      }
    }

    Object.assign(role, dto);
    return this.roleRepo.save(role);
  }

  async remove(id: string, shelterId?: string): Promise<{ message: string }> {
    const role = await this.findOne(id, shelterId);
    await this.roleRepo.remove(role);
    return { message: `Role "${role.name}" deleted successfully` };
  }
}
