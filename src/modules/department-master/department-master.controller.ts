import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
  ApiQuery,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { DepartmentMasterService } from "./department-master.service";
import { CreateDepartmentMasterDto } from "./dto/create-department-master.dto";
import { UpdateDepartmentMasterDto } from "./dto/update-department-master.dto";

@ApiTags("Department Master")
@ApiBearerAuth()
@Controller("department-master")
@UseGuards(JwtAuthGuard)
export class DepartmentMasterController {
  constructor(
    private readonly departmentMasterService: DepartmentMasterService,
  ) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a new department master entry (admin only)",
  })
  @ApiBody({ type: CreateDepartmentMasterDto })
  @ApiResponse({
    status: 201,
    description: "Department master created successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Validation error or duplicate title",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - admin role required" })
  create(@Body() createDto: CreateDepartmentMasterDto) {
    return this.departmentMasterService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: "List all department master entries" })
  @ApiQuery({
    name: "isActive",
    required: false,
    description: "Filter by active status (true/false)",
  })
  @ApiResponse({
    status: 200,
    description: "Array of department master entries",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  findAll(@Query("isActive") isActive?: string) {
    const activeFilter =
      isActive === "true" ? true : isActive === "false" ? false : undefined;
    return this.departmentMasterService.findAll(activeFilter);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a single department master entry by ID" })
  @ApiParam({ name: "id", description: "Department master UUID" })
  @ApiResponse({ status: 200, description: "Department master object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 404, description: "Not found" })
  findOne(@Param("id") id: string) {
    return this.departmentMasterService.findOne(id);
  }

  @Patch(":id")
  @UseGuards(RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a department master entry (admin only)" })
  @ApiParam({ name: "id", description: "Department master UUID" })
  @ApiBody({ type: UpdateDepartmentMasterDto })
  @ApiResponse({
    status: 200,
    description: "Department master updated successfully",
  })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - admin role required" })
  @ApiResponse({ status: 404, description: "Not found" })
  update(
    @Param("id") id: string,
    @Body() updateDto: UpdateDepartmentMasterDto,
  ) {
    return this.departmentMasterService.update(id, updateDto);
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Delete a department master entry (admin only)" })
  @ApiParam({ name: "id", description: "Department master UUID" })
  @ApiResponse({
    status: 200,
    description: "Department master deleted successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - admin role required" })
  @ApiResponse({ status: 404, description: "Not found" })
  remove(@Param("id") id: string) {
    return this.departmentMasterService.remove(id);
  }
}
