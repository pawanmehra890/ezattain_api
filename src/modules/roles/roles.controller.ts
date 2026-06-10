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
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from "@nestjs/swagger";
import { RolesService } from "./roles.service";
import { CreateRoleDto } from "./dto/create-role.dto";
import { UpdateRoleDto } from "./dto/update-role.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Roles")
@ApiBearerAuth()
@Controller("roles")
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a new role with permissions (admin, shelter, or company)",
  })
  @ApiBody({ type: CreateRoleDto })
  @ApiResponse({ status: 201, description: "Role created successfully" })
  @ApiResponse({
    status: 400,
    description: "Validation error or insufficient permissions",
  })
  @ApiResponse({ status: 409, description: "Role name already exists" })
  async create(@Body() dto: CreateRoleDto, @Request() req: any) {
    const role = req.user?.role;
    if (!isAdminRole(role) && role !== "shelter" && role !== "company") {
      throw new BadRequestException(
        "Only admin, shelter, or company users can manage roles",
      );
    }
    const shelterId = role === "shelter" ? req.user?.shelterId : undefined;
    const companyId = role === "company" ? req.user?.userId : undefined;
    return this.rolesService.create(dto, shelterId, companyId);
  }

  @Get()
  @ApiOperation({
    summary:
      "List roles — shelter users see only their own; company sees only their own; admin sees all",
  })
  @ApiResponse({ status: 200, description: "Array of roles" })
  async findAll(@Request() req: any) {
    const role = req.user?.role;
    if (isAdminRole(role)) {
      return this.rolesService.findAll(undefined, undefined);
    }
    if (role === "company") {
      const companyId: string | undefined = req.user?.userId;
      return this.rolesService.findAll(undefined, companyId);
    }
    const shelterId: string | undefined = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException(
        "Unable to determine shelter context for this user",
      );
    }
    return this.rolesService.findAll(shelterId, undefined);
  }

  @Get("my-permissions")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get permissions for the calling team_member or staff based on their customRole",
  })
  @ApiResponse({ status: 200, description: "Permissions object for the role" })
  @ApiResponse({
    status: 400,
    description: "Not a team_member/staff or customRole not set",
  })
  @ApiResponse({ status: 404, description: "Role not found" })
  async getMyPermissions(@Request() req: any) {
    const userRole = req.user?.role;
    const customRole: string | undefined = req.user?.customRole;
    const isSubAdmin = userRole === "admin" && customRole === "sub_admin";
    if (userRole !== "team_member" && userRole !== "staff" && !isSubAdmin) {
      throw new BadRequestException(
        "Only team_member, sub-admin, or staff accounts can use this endpoint",
      );
    }
    if (!customRole) {
      throw new BadRequestException("No customRole assigned to this user");
    }
    // The role may live at the shelter level or the owning company level — resolve both.
    const shelterId: string | undefined = req.user?.shelterId;
    const matched = await this.rolesService.findRoleByNameForShelterUser(
      customRole,
      shelterId,
    );
    if (!matched) {
      throw new NotFoundException(`Role "${customRole}" not found`);
    }
    return { roleName: matched.name, permissions: matched.permissions };
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a single role by ID" })
  @ApiParam({ name: "id", description: "Role UUID" })
  @ApiResponse({ status: 200, description: "Role object" })
  @ApiResponse({ status: 404, description: "Role not found" })
  async findOne(@Param("id") id: string, @Request() req: any) {
    const role = req.user?.role;
    if (!isAdminRole(role) && role !== "shelter" && role !== "company") {
      throw new BadRequestException(
        "Only admin, shelter, or company users can view roles",
      );
    }
    const shelterId = role === "shelter" ? req.user?.shelterId : undefined;
    const companyId = role === "company" ? req.user?.userId : undefined;
    return this.rolesService.findOne(id, shelterId, companyId);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update a role" })
  @ApiParam({ name: "id", description: "Role UUID" })
  @ApiBody({ type: UpdateRoleDto })
  @ApiResponse({ status: 200, description: "Role updated successfully" })
  @ApiResponse({ status: 404, description: "Role not found" })
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateRoleDto,
    @Request() req: any,
  ) {
    const role = req.user?.role;
    if (!isAdminRole(role) && role !== "shelter" && role !== "company") {
      throw new BadRequestException(
        "Only admin, shelter, or company users can update roles",
      );
    }
    const shelterId = role === "shelter" ? req.user?.shelterId : undefined;
    const companyId = role === "company" ? req.user?.userId : undefined;
    return this.rolesService.update(id, dto, shelterId, companyId);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete a role" })
  @ApiParam({ name: "id", description: "Role UUID" })
  @ApiResponse({ status: 200, description: "Role deleted" })
  @ApiResponse({ status: 404, description: "Role not found" })
  async remove(@Param("id") id: string, @Request() req: any) {
    const role = req.user?.role;
    if (!isAdminRole(role) && role !== "shelter" && role !== "company") {
      throw new BadRequestException(
        "Only admin, shelter, or company users can delete roles",
      );
    }
    const shelterId = role === "shelter" ? req.user?.shelterId : undefined;
    const companyId = role === "company" ? req.user?.userId : undefined;
    return this.rolesService.remove(id, shelterId, companyId);
  }
}
