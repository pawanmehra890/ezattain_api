import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not } from 'typeorm';
import { Menu } from './entities/menu.entity';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';
import { PlanFeature } from '../member-plans/entities/plan-feature.entity';

@Injectable()
export class MenusService {
  constructor(
    @InjectRepository(Menu)
    private readonly menuRepository: Repository<Menu>,
    @InjectRepository(PlanFeature)
    private readonly planFeatureRepo: Repository<PlanFeature>,
  ) { }

  private async calculateAndShiftOrder(parentId: string, afterMenuId?: string): Promise<number> {
    let newOrder = 0;

    if (afterMenuId) {
      const targetMenu = await this.menuRepository.findOne({ where: { id: afterMenuId } });
      if (targetMenu) {
        newOrder = targetMenu.order + 1;
      }
    }

    // Shift subsequent menus down
    await this.menuRepository
      .createQueryBuilder()
      .update(Menu)
      .set({ order: () => '"order" + 1' })
      .where('"parentId" = :parentId', { parentId: parentId || '0' })
      .andWhere('"order" >= :newOrder', { newOrder })
      .execute();

    return newOrder;
  }

  async create(createMenuDto: CreateMenuDto): Promise<Menu> {
    const existingMenu = await this.menuRepository.findOne({
      where: { menuCode: createMenuDto.menuCode },
    });

    if (existingMenu) {
      throw new ConflictException(`Menu with code '${createMenuDto.menuCode}' already exists.`);
    }

    const parentId = createMenuDto.parentId || '0';
    const newOrder = await this.calculateAndShiftOrder(parentId, createMenuDto.afterMenuId);

    const { afterMenuId, ...menuData } = createMenuDto;

    const menu = this.menuRepository.create({
      ...menuData,
      parentId,
      order: newOrder,
    });

    return this.menuRepository.save(menu);
  }

  async findAllPrivate(): Promise<Menu[]> {
    return this.menuRepository
      .createQueryBuilder('menu')
      .leftJoinAndSelect('menu.planFeature', 'planFeature')
      .where('menu.isActive = true')
      .orderBy('menu.order', 'ASC')
      .getMany();
  }

  /** Returns all active menus (Private + Admin) for the admin navigation */
  async findAllNavigation(): Promise<Menu[]> {
    return this.menuRepository
      .createQueryBuilder('menu')
      .leftJoinAndSelect('menu.planFeature', 'planFeature')
      .where('menu.isActive = true')
      .orderBy('menu.order', 'ASC')
      .getMany();
  }

  async findAll(status?: string): Promise<Menu[]> {
    const query = this.menuRepository
      .createQueryBuilder('menu')
      .leftJoinAndSelect('menu.planFeature', 'planFeature')
      .orderBy('menu.order', 'ASC');

    if (status) {
      query.andWhere('menu.isActive = :isActive', { isActive: status === 'active' });
    }

    return query.getMany();
  }

  async findOne(id: string): Promise<Menu> {
    const menu = await this.menuRepository.findOne({ where: { id } });
    if (!menu) {
      throw new NotFoundException(`Menu with ID '${id}' not found`);
    }
    return menu;
  }

  async update(id: string, updateMenuDto: UpdateMenuDto): Promise<Menu> {
    const menu = await this.findOne(id);

    if (updateMenuDto.menuCode && updateMenuDto.menuCode !== menu.menuCode) {
      const existingMenu = await this.menuRepository.findOne({
        where: { menuCode: updateMenuDto.menuCode, id: Not(id) },
      });
      if (existingMenu) {
        throw new ConflictException(`Menu with code '${updateMenuDto.menuCode}' already exists.`);
      }
    }

    const parentId = updateMenuDto.parentId !== undefined ? updateMenuDto.parentId : menu.parentId;

    let newOrder = menu.order;
    // Only recalculate order if afterMenuId is explicitly provided in the payload
    if ('afterMenuId' in updateMenuDto) {
      newOrder = await this.calculateAndShiftOrder(parentId, updateMenuDto.afterMenuId);
    } else if (updateMenuDto.parentId !== undefined && updateMenuDto.parentId !== menu.parentId) {
      // If parent changed but no afterMenuId, put it at the top of new parent
      newOrder = await this.calculateAndShiftOrder(parentId, undefined);
    }

    const { afterMenuId, ...menuData } = updateMenuDto;

    Object.assign(menu, { ...menuData, order: newOrder });
    return this.menuRepository.save(menu);
  }

  async reorder(items: { id: string; order: number }[]): Promise<void> {
    await Promise.all(
      items.map(({ id, order }) =>
        this.menuRepository.update(id, { order }),
      ),
    );
  }

  async remove(id: string): Promise<void> {
    const menu = await this.findOne(id);
    await this.menuRepository.remove(menu);
  }

  async upsertFeature(menuId: string, name: string, description?: string): Promise<PlanFeature> {
    const menu = await this.findOne(menuId);


    let feature = await this.planFeatureRepo.findOne({ where: { menuId } });
    if (!feature) {
      feature = this.planFeatureRepo.create({ menuId });
    }

    // Check for unique name conflict if changing name
    if (feature.name !== name) {
      const existing = await this.planFeatureRepo.findOne({ where: { name } });
      if (existing && existing.id !== feature.id) {
        throw new ConflictException(`A feature with name '${name}' already exists.`);
      }
    }

    feature.name = name;
    feature.description = description;

    return this.planFeatureRepo.save(feature);
  }
}
