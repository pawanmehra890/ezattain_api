import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Param,
  Body,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UnauthorizedException,
  UseGuards,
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
import { DevicesService } from "./devices.service";
import { AddDeviceDto } from "./dto/add-device.dto";
import { UpdateDeviceDto } from "./dto/update-device.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { CreateDeviceModelNameDto } from "./dto/create-device-model-name.dto";
import { DeviceModelNamesService } from "./device-model-names.service";

@ApiTags("Devices")
@ApiBearerAuth()
@Controller("devices")
export class DevicesController {
  constructor(
    private readonly devicesService: DevicesService,
    private readonly deviceModelNamesService: DeviceModelNamesService,
  ) {}

  @Post("add")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Register a new device/machine. Shelter users use their token shelterId; company users pass facilityId in the body.",
  })
  @ApiBody({ type: AddDeviceDto })
  @ApiResponse({ status: 201, description: "Device registered successfully" })
  @ApiResponse({ status: 400, description: "Shelter/Facility ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async addDevice(@Body() addDeviceDto: AddDeviceDto, @Request() req: any) {
    try {
      const role: string = req.user?.role;
      let shelterId: string | undefined;
      let companyId: string | undefined;

      if (role === "company") {
        // Company users must supply facilityId in the request body
        shelterId = (addDeviceDto as any).facilityId;
        companyId = req.user?.userId;
        if (!shelterId)
          throw new BadRequestException(
            "facilityId is required for company users.",
          );
      } else {
        shelterId = req.user?.shelterId;
        if (!shelterId)
          throw new BadRequestException(
            "Shelter ID not found in token. Only shelter users can create devices.",
          );
      }

      return await this.devicesService.addDevice(
        addDeviceDto,
        shelterId,
        companyId,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Get("model-names")
  @UseGuards(RolesGuard)
  @Roles("admin", "company", "shelter", "staff")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "List active device model name options for dropdowns",
    description:
      "Returns the master list of device model names used when adding devices.",
  })
  @ApiResponse({
    status: 200,
    description: "List of active device model names",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getDeviceModelNames() {
    return this.deviceModelNamesService.findAllActive();
  }

  @Post("model-names")
  @UseGuards(RolesGuard)
  @Roles("admin")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a device model name option (admin only)" })
  @ApiBody({ type: CreateDeviceModelNameDto })
  @ApiResponse({ status: 201, description: "Device model name created" })
  @ApiResponse({
    status: 400,
    description: "Validation error or duplicate name",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async createDeviceModelName(@Body() dto: CreateDeviceModelNameDto) {
    return this.deviceModelNamesService.create(dto);
  }

  @Get("series/:series")
  @ApiOperation({ summary: "Get a device by its series number" })
  @ApiParam({
    name: "series",
    description: "Device series number",
    example: "ABC123",
  })
  @ApiResponse({ status: 200, description: "Device object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findBySeries(@Param("series") series: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.devicesService.findBySeries(series, shelterId);
  }

  @Get("status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check the online/offline status of a device by series number",
  })
  @ApiQuery({
    name: "series",
    required: true,
    description: "Device series number",
    example: "ABC123",
  })
  @ApiResponse({ status: 200, description: "Device status object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkDeviceStatus(
    @Query("series") series: string,
    @Request() req: any,
  ) {
    try {
      if (!series) throw new Error("Series parameter is required");
      const shelterId = req.user?.shelterId;
      return await this.devicesService.checkDeviceStatus(series, shelterId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Get()
  @ApiOperation({
    summary:
      "List all devices – company sees only their own; shelter users see only their own; admin sees all or filters by shelterId",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiResponse({ status: 200, description: "Paginated list of devices" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
  ) {
    const role: string = req.user?.role;
    const tokenShelterId = req.user?.shelterId;
    const pageNum = parseInt(page || "1", 10) || 1;
    const limitNum = parseInt(limit || "15", 10) || 15;
    const sortDir = sortOrder === "DESC" ? "DESC" : "ASC";
    const scope = resolveListScope(
      role,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam?.trim() || undefined,
    );

    if (
      (role === "shelter" || role === "staff") &&
      scope.shelterId &&
      tokenShelterId &&
      scope.shelterId !== tokenShelterId
    ) {
      throw new BadRequestException(
        "You can only view devices for your own shelter",
      );
    }

    return this.devicesService.findAllScoped(
      scope,
      pageNum,
      limitNum,
      sortBy,
      sortDir,
    );
  }

  @Get("delete-requests")
  @ApiOperation({ summary: "List pending device delete requests (admin only)" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiResponse({
    status: 200,
    description: "Paginated list of pending delete requests",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Admin only" })
  async findDeleteRequests(
    @Request() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    if (!isAdminRole(req.user?.role))
      throw new UnauthorizedException(
        "Only admin users can view delete requests",
      );
    const pageNum = parseInt(page || "1", 10) || 1;
    const limitNum = parseInt(limit || "15", 10) || 15;
    return this.devicesService.findDeleteRequests(
      pageNum,
      limitNum,
      shelterId?.trim() || undefined,
    );
  }

  @Get("deleted")
  @ApiOperation({
    summary:
      "List permanently deleted devices from the delete log (admin only)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiQuery({ name: "page", required: false, example: 1 })
  @ApiQuery({ name: "limit", required: false, example: 15 })
  @ApiResponse({
    status: 200,
    description: "Paginated list of deleted devices",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Admin only" })
  async findDeletedDevices(
    @Request() req: any,
    @Query("shelterId") shelterId?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
  ) {
    if (!isAdminRole(req.user?.role))
      throw new UnauthorizedException(
        "Only admin users can view deleted devices",
      );
    const pageNum = parseInt(page || "1", 10) || 1;
    const limitNum = parseInt(limit || "15", 10) || 15;
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";
    return this.devicesService.findDeletedDevices(
      pageNum,
      limitNum,
      shelterId?.trim() || undefined,
      sortBy,
      sortDir,
    );
  }

  @Post("delete-requests/:id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Approve a device delete request and remove the device (admin only)",
  })
  @ApiParam({
    name: "id",
    description: "Device ID with pending delete request",
  })
  @ApiResponse({
    status: 200,
    description: "Request approved and device deleted",
  })
  async approveDeleteRequest(@Param("id") id: string, @Request() req: any) {
    try {
      if (!isAdminRole(req.user?.role))
        throw new UnauthorizedException(
          "Only admin users can approve delete requests",
        );
      const adminUserId = req.user?.userId || req.user?.id;
      if (!adminUserId)
        throw new BadRequestException("User ID not found in token");
      return await this.devicesService.approveDeleteRequest(id, adminUserId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("delete-requests/:id/reject")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reject a device delete request (admin only)" })
  @ApiParam({
    name: "id",
    description: "Device ID with pending delete request",
  })
  @ApiResponse({ status: 200, description: "Request rejected" })
  async rejectDeleteRequest(@Param("id") id: string, @Request() req: any) {
    try {
      if (!isAdminRole(req.user?.role))
        throw new UnauthorizedException(
          "Only admin users can reject delete requests",
        );
      const adminUserId = req.user?.userId || req.user?.id;
      if (!adminUserId)
        throw new BadRequestException("User ID not found in token");
      return await this.devicesService.rejectDeleteRequest(id, adminUserId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Put("update/:series")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a device by series number (admin only)" })
  @ApiParam({
    name: "series",
    description: "Device series number",
    example: "ABC123",
  })
  @ApiBody({ type: UpdateDeviceDto })
  @ApiResponse({ status: 200, description: "Device updated" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Only admin users can update devices",
  })
  async updateDevice(
    @Param("series") series: string,
    @Body() updateDeviceDto: UpdateDeviceDto,
    @Request() req: any,
  ) {
    try {
      if (!isAdminRole(req.user?.role))
        throw new UnauthorizedException("Only admin users can update devices");
      if (!series)
        throw new BadRequestException("Series parameter is required");
      return await this.devicesService.updateDevice(series, updateDeviceDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post(":series/delete-request")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Request deletion of a device (shelter only – sends email to support)",
  })
  @ApiParam({
    name: "series",
    description: "Device series number",
    example: "ABC123",
  })
  @ApiResponse({ status: 200, description: "Deletion request submitted" })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async requestDeleteDevice(
    @Param("series") series: string,
    @Request() req: any,
  ) {
    try {
      if (!series)
        throw new BadRequestException("Series parameter is required");
      const requestedBy = req.user?.userId || req.user?.id;
      if (!requestedBy)
        throw new BadRequestException("User ID not found in token");
      return await this.devicesService.requestDeleteDevice(series, requestedBy);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Delete(":series")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Hard-delete a device from the database (admin only)",
  })
  @ApiParam({
    name: "series",
    description: "Device series number",
    example: "ABC123",
  })
  @ApiResponse({ status: 200, description: "Device deleted" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Only admin users can delete devices",
  })
  async hardDeleteDevice(@Param("series") series: string, @Request() req: any) {
    try {
      if (!isAdminRole(req.user?.role))
        throw new UnauthorizedException("Only admin users can delete devices");
      if (!series)
        throw new BadRequestException("Series parameter is required");
      const deletedBy = req.user?.userId || req.user?.id;
      if (!deletedBy)
        throw new BadRequestException("User ID not found in token");
      return await this.devicesService.hardDeleteDevice(series, deletedBy);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}
