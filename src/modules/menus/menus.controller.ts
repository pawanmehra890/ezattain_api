import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { MenusService } from './menus.service';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';
import { ReorderMenusDto } from './dto/reorder-menus.dto';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('menus')
@UseGuards(RolesGuard)
export class MenusController {
  constructor(private readonly menusService: MenusService) { }

  @Post()
  @Roles('admin')
  create(@Body() createMenuDto: CreateMenuDto) {
    return this.menusService.create(createMenuDto);
  }

  @Get()
  @Roles('admin')
  findAll(@Query('status') status?: string) {
    return this.menusService.findAll(status);
  }

  @Get('private')
  findAllPrivate() {
    return this.menusService.findAllPrivate();
  }

  @Get('navigation')
  findAllNavigation() {
    return this.menusService.findAllNavigation();
  }

  @Get(':id')
  @Roles('admin')
  findOne(@Param('id') id: string) {
    return this.menusService.findOne(id);
  }

  @Patch('reorder')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  reorder(@Body() dto: ReorderMenusDto) {
    return this.menusService.reorder(dto.items);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Param('id') id: string, @Body() updateMenuDto: UpdateMenuDto) {
    return this.menusService.update(id, updateMenuDto);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id') id: string) {
    return this.menusService.remove(id);
  }

  @Post(':id/feature')
  @Roles('admin')
  upsertFeature(
    @Param('id') id: string,
    @Body() body: { name: string; description?: string }
  ) {
    return this.menusService.upsertFeature(id, body.name, body.description);
  }
}
