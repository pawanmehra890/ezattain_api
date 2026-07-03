import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Delete,
  Patch,
  Query,
  Request,
  HttpCode,
  HttpStatus,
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
import { RoomsService } from "./rooms.service";
import { CreateRoomDto } from "./dto/create-room.dto";
import { CreateRoomWithBedDto } from "./dto/create-room-with-bed.dto";
import { AddBedToRoomDto } from "./dto/add-bed-to-room.dto";
import { UpdateBedStatusDto } from "./dto/update-bed-status.dto";
import { RoomsUploadExcelDto } from "./dto/upload-excel.dto";
import { UploadExcelAdminDto } from "./dto/upload-excel-admin.dto";
import { AssignUserToBedDto } from "./dto/assign-user-to-bed.dto";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";
import { StaffFacilityScopeService } from "../../common/services/staff-facility-scope.service";

@ApiTags("Rooms & Beds")
@ApiBearerAuth()
@Controller("rooms")
export class RoomsController {
  constructor(
    private readonly roomsService: RoomsService,
    private readonly staffFacilityScope: StaffFacilityScopeService,
  ) {}

  @Post("admin/upload-excel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Upload rooms Excel with explicit shelterId (admin only)",
  })
  @ApiBody({ type: UploadExcelAdminDto })
  @ApiResponse({ status: 200, description: "Rooms imported successfully" })
  @ApiResponse({ status: 400, description: "Not admin or missing shelterId" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadExcelAdmin(
    @Body() uploadExcelAdminDto: UploadExcelAdminDto,
    @Request() req: any,
  ) {
    const userRole = req.user?.role;
    if (!isAdminRole(userRole)) {
      throw new BadRequestException(
        "Only admin users can access this endpoint",
      );
    }
    if (!uploadExcelAdminDto.shelterId) {
      throw new BadRequestException("Shelter ID is required");
    }
    const uploadExcelDto: RoomsUploadExcelDto = {
      file: uploadExcelAdminDto.file,
    };
    return this.roomsService.uploadExcel(
      uploadExcelDto,
      uploadExcelAdminDto.shelterId,
    );
  }

  @Post("upload-excel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Upload rooms Excel (shelter role only – shelterId taken from token)",
  })
  @ApiBody({ type: RoomsUploadExcelDto })
  @ApiResponse({ status: 200, description: "Rooms imported successfully" })
  @ApiResponse({ status: 400, description: "Shelter ID missing from token" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async uploadExcel(
    @Body() uploadExcelDto: RoomsUploadExcelDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException(
        "Shelter ID not found in token. Only shelter users can upload rooms.",
      );
    }
    return this.roomsService.uploadExcel(uploadExcelDto, shelterId);
  }

  @Post("with-bed")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Create a room together with one or more beds in a single request (shelter only)",
  })
  @ApiBody({ type: CreateRoomWithBedDto })
  @ApiResponse({
    status: 201,
    description: "Room with beds created successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing from token or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async createRoomWithBed(
    @Body() createRoomWithBedDto: CreateRoomWithBedDto,
    @Request() req: any,
  ) {
    const shelterId = createRoomWithBedDto.shelterId || req.user?.shelterId;
    const userRole = req.user?.role;
    const companyId = req.user?.userId;
    if (userRole != "company") {
      throw new BadRequestException("Only company can create rooms.");
    }
    return this.roomsService.createRoomWithBed(
      createRoomWithBedDto,
      shelterId,
      req.user,
      companyId,
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create an empty room (shelter only – add beds separately)",
  })
  @ApiBody({ type: CreateRoomDto })
  @ApiResponse({ status: 201, description: "Room created successfully" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing from token or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(@Body() createRoomDto: CreateRoomDto, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException(
        "Shelter ID not found in token. Only shelter users can create rooms.",
      );
    }
    return this.roomsService.create(createRoomDto, shelterId, req.user);
  }

  @Get("assignments")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all current bed assignments with client details (scoped to shelter from token)",
  })
  @ApiResponse({
    status: 200,
    description: "Array of bed assignment records with client info",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllBedAssignments(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.getAllBedAssignments(shelterId);
  }

  @Get("rooms-with-assignments")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all rooms including their beds and current client assignments",
  })
  @ApiResponse({
    status: 200,
    description: "Array of rooms with nested bed and assignment data",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllRoomsWithBedAssignments(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.getAllRoomsWithBedAssignments(shelterId);
  }

  @Get("complete-data")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get complete room–bed–client data for a shelter" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID (admin); defaults to token shelter",
  })
  @ApiResponse({
    status: 200,
    description: "Full room, bed, and client assignment dataset",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getCompleteRoomBedUserData(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const tokenShelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam?.trim() || undefined,
    );
    // Staff: honor the header-selected facility only when mapped to them.
    if (userRole === "staff") {
      scope.shelterId = await this.staffFacilityScope.resolveShelterId(
        req.user?.userId,
        tokenShelterId,
        shelterIdParam,
      );
    }
    return this.roomsService.getCompleteRoomBedUserData(scope);
  }

  @Get("beds")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all beds with their parent room info for a shelter",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID (admin); defaults to token shelter",
  })
  @ApiResponse({
    status: 200,
    description: "Array of bed objects with room details",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllBedrooms(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const shelterId = shelterIdParam || req.user?.shelterId;
    return this.roomsService.getAllBedrooms(shelterId);
  }

  @Get("unassigned-clients")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get all clients not currently assigned to any bed (admin sees all; shelter/staff scoped)",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company only)",
  })
  @ApiResponse({
    status: 200,
    description: "Array of unassigned client records",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getUnassignedClients(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const tokenShelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam,
    );
    return this.roomsService.getUnassignedClients(
      scope.shelterId,
      scope.companyId,
    );
  }

  @Get("room-number/:roomNumber")
  @ApiOperation({
    summary: "Find a room by its room number (scoped to token shelter)",
  })
  @ApiParam({
    name: "roomNumber",
    description: "Room number string",
    example: "101",
  })
  @ApiResponse({ status: 200, description: "Room object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByRoomNumber(
    @Param("roomNumber") roomNumber: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.findByRoomNumber(roomNumber, shelterId);
  }

  @Get("shelter/:shelterId/beds")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all beds for a specific shelter by shelter ID (path param)",
  })
  @ApiParam({
    name: "shelterId",
    description: "Shelter UUID",
    example: "shelter-uuid-1234",
  })
  @ApiResponse({
    status: 200,
    description: "Array of bed objects with room details",
  })
  @ApiResponse({ status: 400, description: "Shelter ID is required" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllBedsByShelterId(@Param("shelterId") shelterId: string) {
    if (!shelterId) {
      throw new BadRequestException("Shelter ID is required");
    }
    return this.roomsService.getAllBedrooms(shelterId);
  }

  @Get()
  @ApiOperation({
    summary:
      "List rooms – shelter/staff see own shelter; admin/company can filter by shelterId",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin/company)",
  })
  @ApiQuery({
    name: "room",
    required: false,
    description: "Filter by room number",
    example: "101",
  })
  @ApiQuery({
    name: "status",
    required: false,
    description: "Filter by bed status",
    enum: ["vacant", "occupied", "out of order"],
  })
  @ApiQuery({
    name: "page",
    required: false,
    example: 1,
    description: "Page number (default: 1)",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 10,
    description: "Results per page (default: 10)",
  })
  @ApiQuery({
    name: "noPagination",
    required: false,
    example: false,
    description: "Return all records without pagination",
  })
  @ApiResponse({
    status: 200,
    description: "Paginated list of rooms with bed info",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
    @Query("room") roomNumber?: string,
    @Query("status") status?: string,
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
    @Query("noPagination") noPaginationParam?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
  ) {
    const tokenShelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const page = pageParam ? parseInt(pageParam, 10) : 1;
    const limit = limitParam ? parseInt(limitParam, 10) : 10;
    const noPagination = noPaginationParam === "true";
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";

    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam?.trim() || undefined,
    );
    const includeShelterName = userRole === "company" || isAdminRole(userRole);

    return this.roomsService.findAll(
      scope,
      roomNumber,
      status,
      includeShelterName,
      page,
      limit,
      noPagination,
      sortBy,
      sortDir,
    );
  }

  @Patch(":id/room-status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Mark all beds in a room as out of order or restore to vacant",
  })
  @ApiParam({ name: "id", description: "Room UUID" })
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        status: { type: "string", enum: ["out of order", "vacant"] },
      },
    },
  })
  @ApiResponse({ status: 200, description: "Room status updated successfully" })
  @ApiResponse({
    status: 400,
    description: "Room has occupied beds or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateRoomStatus(
    @Param("id") id: string,
    @Body("status") status: "out of order" | "vacant",
    @Request() req: any,
  ) {
    if (status !== "out of order" && status !== "vacant") {
      throw new BadRequestException(
        'Status must be "out of order" or "vacant"',
      );
    }
    const shelterId = req.user?.shelterId;
    return this.roomsService.updateRoomStatus(id, status, shelterId);
  }

  @Patch(":id/beds/status")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Update the status of a specific bed in a room (vacant / out of order)",
  })
  @ApiParam({ name: "id", description: "Room UUID" })
  @ApiBody({ type: UpdateBedStatusDto })
  @ApiResponse({ status: 200, description: "Bed status updated successfully" })
  @ApiResponse({
    status: 400,
    description: "Validation error or invalid status value",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateBedStatus(
    @Param("id") id: string,
    @Body() updateBedStatusDto: UpdateBedStatusDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.updateBedStatus(id, updateBedStatusDto, shelterId);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Update room details (roomNumber, floor) by room ID",
  })
  @ApiParam({ name: "id", description: "Room UUID" })
  @ApiBody({ type: CreateRoomDto })
  @ApiResponse({ status: 200, description: "Room updated successfully" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateData: Partial<CreateRoomDto>,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.update(id, updateData, shelterId);
  }

  @Post(":id/beds")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Add a new bed to an existing room" })
  @ApiParam({ name: "id", description: "Room UUID" })
  @ApiBody({ type: AddBedToRoomDto })
  @ApiResponse({ status: 200, description: "Bed added to room successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async addBedToRoom(
    @Param("id") id: string,
    @Body() addBedToRoomDto: AddBedToRoomDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.addBedToRoom(id, addBedToRoomDto, shelterId);
  }

  @Post(":roomId/beds/:bedNumber/assign")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Assign a client to a specific bed by enroll ID" })
  @ApiParam({ name: "roomId", description: "Room UUID" })
  @ApiParam({
    name: "bedNumber",
    description: "Bed number string",
    example: "A1",
  })
  @ApiBody({ type: AssignUserToBedDto })
  @ApiResponse({
    status: 200,
    description: "Client assigned to bed successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Bed already occupied or client not found",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async assignUserToBed(
    @Param("roomId") roomId: string,
    @Param("bedNumber") bedNumber: string,
    @Body() assignUserToBedDto: AssignUserToBedDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.assignUserToBed(
      roomId,
      bedNumber,
      assignUserToBedDto,
      shelterId,
    );
  }

  @Delete(":roomId/beds/:bedNumber/assign")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Unassign / vacate a client from a specific bed" })
  @ApiParam({ name: "roomId", description: "Room UUID" })
  @ApiParam({
    name: "bedNumber",
    description: "Bed number string",
    example: "A1",
  })
  @ApiResponse({
    status: 200,
    description: "Client unassigned from bed successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async unassignUserFromBed(
    @Param("roomId") roomId: string,
    @Param("bedNumber") bedNumber: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.unassignUserFromBed(roomId, bedNumber, shelterId);
  }

  @Delete(":roomId/beds/:bedNumber")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Delete an individual bed from a room (fails if bed is occupied)",
  })
  @ApiParam({ name: "roomId", description: "Room UUID" })
  @ApiParam({
    name: "bedNumber",
    description: "Bed number to delete",
    example: "A1",
  })
  @ApiResponse({ status: 200, description: "Bed deleted successfully" })
  @ApiResponse({ status: 400, description: "Bed is currently occupied" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async deleteBed(
    @Param("roomId") roomId: string,
    @Param("bedNumber") bedNumber: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.deleteBed(roomId, bedNumber, shelterId);
  }

  @Patch(":roomId/beds/:bedNumber/restore")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Restore a previously soft-deleted bed back to vacant",
  })
  @ApiParam({ name: "roomId", description: "Room UUID" })
  @ApiParam({
    name: "bedNumber",
    description: "Bed number to restore",
    example: "A1",
  })
  @ApiResponse({ status: 200, description: "Bed restored successfully" })
  @ApiResponse({ status: 400, description: "Bed is not deleted" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async restoreBed(
    @Param("roomId") roomId: string,
    @Param("bedNumber") bedNumber: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.restoreBed(roomId, bedNumber, shelterId);
  }

  @Delete(":roomId/room")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Delete an entire room and all its beds (fails if any bed is occupied)",
  })
  @ApiParam({ name: "roomId", description: "Room UUID" })
  @ApiResponse({ status: 200, description: "Room deleted successfully" })
  @ApiResponse({
    status: 400,
    description: "One or more beds are currently occupied",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async deleteRoom(@Param("roomId") roomId: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.deleteRoom(roomId, shelterId);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Delete a room record by ID" })
  @ApiParam({ name: "id", description: "Room UUID" })
  @ApiResponse({ status: 200, description: "Room deleted successfully" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async remove(@Param("id") id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.roomsService.remove(id, shelterId);
  }
}
