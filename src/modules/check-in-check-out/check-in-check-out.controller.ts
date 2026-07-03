import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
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
import { CheckInCheckOutService } from "./check-in-check-out.service";
import { CheckInDto } from "./dto/check-in.dto";
import { CheckOutDto } from "./dto/check-out.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";

@ApiTags("Check-in / Check-out")
@ApiBearerAuth()
@Controller("check-in-check-out")
export class CheckInCheckOutController {
  constructor(
    private readonly checkInCheckOutService: CheckInCheckOutService,
  ) {}

  @Get("rooms/:roomNumber/beds")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get all beds in a room (used to populate bed selection UI)",
  })
  @ApiParam({
    name: "roomNumber",
    description: "Room number string",
    example: "101",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID for admin users",
  })
  @ApiResponse({
    status: 200,
    description: "Array of beds in the specified room",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getBedsByRoomNumber(
    @Param("roomNumber") roomNumber: string,
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const shelterId = req.user?.shelterId || shelterIdParam;
    return this.checkInCheckOutService.getBedsByRoomNumber(
      roomNumber,
      shelterId,
    );
  }

  @Get("rooms/:roomNumber/beds/:bedNumber/user")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Get the client currently assigned to a specific bed (for pre-fill on check-out)",
  })
  @ApiParam({
    name: "roomNumber",
    description: "Room number string",
    example: "101",
  })
  @ApiParam({
    name: "bedNumber",
    description: "Bed number string",
    example: "A1",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID for admin/company users",
  })
  @ApiResponse({
    status: 200,
    description: "Client details for the bed occupant",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getUserDetailsByBed(
    @Param("roomNumber") roomNumber: string,
    @Param("bedNumber") bedNumber: string,
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const shelterId = req.user?.shelterId || shelterIdParam;
    return this.checkInCheckOutService.getUserDetailsByBed(
      roomNumber,
      bedNumber,
      shelterId,
    );
  }

  @Post("check-in")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Manually check a client into a bed and create an attendance record",
  })
  @ApiBody({ type: CheckInDto })
  @ApiResponse({
    status: 200,
    description: "Client checked in successfully; attendance record created",
  })
  @ApiResponse({
    status: 400,
    description: "Bed already occupied or client not found",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkIn(@Body() checkInDto: CheckInDto, @Request() req: any) {
    try {
      return await this.checkInCheckOutService.checkIn(checkInDto, req.user);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("check-out")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Manually check a client out of a bed and create a departure attendance record",
  })
  @ApiBody({ type: CheckOutDto })
  @ApiResponse({
    status: 200,
    description: "Client checked out successfully; attendance record created",
  })
  @ApiResponse({
    status: 400,
    description: "Bed is not occupied by the specified client",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkOut(@Body() checkOutDto: CheckOutDto, @Request() req: any) {
    try {
      return await this.checkInCheckOutService.checkOut(checkOutDto, req.user);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Get("history")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get full check-in/check-out event history" })
  @ApiResponse({
    status: 200,
    description: "Array of check-in/check-out history records",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getAllCheckInCheckOutHistory() {
    return this.checkInCheckOutService.getAllCheckInCheckOutHistory();
  }
}
