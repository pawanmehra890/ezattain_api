import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Request,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from '@nestjs/swagger';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { isAdminRole } from '../../common/utils/role.utils';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new role with permissions (admin only)' })
  @ApiBody({ type: CreateRoleDto })
  @ApiResponse({ status: 201, description: 'Role created successfully' })
  @ApiResponse({ status: 400, description: 'Validation error or not admin' })
  @ApiResponse({ status: 409, description: 'Role name already exists' })
  async create(@Body() dto: CreateRoleDto, @Request() req: any) {
    if (req.user?.role !== 'admin') {
      throw new BadRequestException('Only admin can manage roles');
    }
    return this.rolesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all roles (admin only)' })
  @ApiResponse({ status: 200, description: 'Array of roles' })
  async findAll(@Request() req: any) {
    if (!isAdminRole(req.user?.role)) {
      throw new BadRequestException('Only admin can view roles');
    }
    return this.rolesService.findAll();
  }

  @Get('my-permissions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get permissions for the calling team_member based on their customRole' })
  @ApiResponse({ status: 200, description: 'Permissions object for the team member role' })
  @ApiResponse({ status: 400, description: 'Not a team_member or customRole not set' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  async getMyPermissions(@Request() req: any) {
    if (req.user?.role !== 'team_member') {
      throw new BadRequestException('Only team_member accounts can use this endpoint');
    }
    const customRole: string | undefined = req.user?.customRole;
    if (!customRole) {
      throw new BadRequestException('No customRole assigned to this team member');
    }
    const roles = await this.rolesService.findAll();
    const matched = roles.find((r) => r.name.toLowerCase() === customRole.toLowerCase());
    if (!matched) {
      throw new NotFoundException(`Role "${customRole}" not found`);
    }
    return { roleName: matched.name, permissions: matched.permissions };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a single role by ID (admin only)' })
  @ApiParam({ name: 'id', description: 'Role UUID' })
  @ApiResponse({ status: 200, description: 'Role object' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  async findOne(@Param('id') id: string, @Request() req: any) {
    if (!isAdminRole(req.user?.role)) {
      throw new BadRequestException('Only admin can view roles');
    }
    return this.rolesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a role (admin only)' })
  @ApiParam({ name: 'id', description: 'Role UUID' })
  @ApiBody({ type: UpdateRoleDto })
  @ApiResponse({ status: 200, description: 'Role updated successfully' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @Request() req: any,
  ) {
    if (req.user?.role !== 'admin') {
      throw new BadRequestException('Only admin can update roles');
    }
    return this.rolesService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a role (admin only)' })
  @ApiParam({ name: 'id', description: 'Role UUID' })
  @ApiResponse({ status: 200, description: 'Role deleted' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  async remove(@Param('id') id: string, @Request() req: any) {
    if (req.user?.role !== 'admin') {
      throw new BadRequestException('Only admin can delete roles');
    }
    return this.rolesService.remove(id);
  }
}
