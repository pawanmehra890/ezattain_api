import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  ForbiddenException,
  BadRequestException,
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
import { ClientsService } from "./clients.service";
import { CreateClientDto } from "./dto/create-client.dto";
import { RemoveClientDto } from "./dto/remove-client.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Clients (Local)")
@ApiBearerAuth()
@Controller("clients")
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a local client record (staff/employee only)",
  })
  @ApiBody({ type: CreateClientDto })
  @ApiResponse({ status: 201, description: "Client created" })
  @ApiResponse({
    status: 400,
    description: "Employee ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Only employees can create clients",
  })
  async create(@Body() createClientDto: CreateClientDto, @Request() req: any) {
    if (req.user?.role !== "staff") {
      throw new ForbiddenException("Only employees can create clients");
    }
    const employeeId = req.user?.employeeId;
    if (!employeeId) {
      throw new BadRequestException("Employee ID not found in token");
    }
    delete createClientDto.shelterId;
    return this.clientsService.create(
      createClientDto,
      employeeId,
      req.user?.userId,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "List all clients, optionally filtered by shelterId or search term",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by name, email, or phone",
  })
  @ApiResponse({ status: 200, description: "Array of client records" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
    @Query("search") search?: string,
  ) {
    if (!shelterIdParam && !search) return this.clientsService.findAll();
    return this.clientsService.findAll(shelterIdParam, search);
  }

  @Get(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get a single client by ID (staff see only their own; shelter sees all in their shelter)",
  })
  @ApiParam({ name: "id", description: "Client MongoDB ObjectId" })
  @ApiResponse({ status: 200, description: "Client object" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(@Param("id") id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    if (userRole === "staff" && employeeId)
      return this.clientsService.findOneByEmployee(id, employeeId, shelterId);
    return this.clientsService.findOne(id, shelterId);
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a client record" })
  @ApiParam({ name: "id", description: "Client MongoDB ObjectId" })
  @ApiBody({ type: CreateClientDto })
  @ApiResponse({ status: 200, description: "Client updated" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateData: Partial<CreateClientDto>,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    if (userRole === "staff" && employeeId)
      return this.clientsService.updateByEmployee(
        id,
        employeeId,
        shelterId,
        updateData,
      );
    return this.clientsService.update(id, shelterId, updateData);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Delete a client record" })
  @ApiParam({ name: "id", description: "Client MongoDB ObjectId" })
  @ApiResponse({ status: 200, description: "Client deleted" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async remove(@Param("id") id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const employeeId = req.user?.employeeId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    if (userRole === "staff" && employeeId)
      return this.clientsService.removeByEmployee(id, employeeId, shelterId);
    return this.clientsService.remove(id, shelterId);
  }

  @Post("remove")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Remove clients by enrollId array (also removes from external device if applicable)",
  })
  @ApiBody({ type: RemoveClientDto })
  @ApiResponse({ status: 200, description: "Clients removed" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async removeClient(
    @Body() removeClientDto: RemoveClientDto,
    @Request() req: any,
  ) {
    try {
      const shelterId = req.user?.shelterId;
      return await this.clientsService.removeClient(removeClientDto, shelterId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}
