import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MenusService } from './menus.service';
import { MenusController } from './menus.controller';
import { Menu } from './entities/menu.entity';
import { PlanFeature } from '../member-plans/entities/plan-feature.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Menu, PlanFeature])],
  controllers: [MenusController],
  providers: [MenusService],
  exports: [MenusService],
})
export class MenusModule {}
