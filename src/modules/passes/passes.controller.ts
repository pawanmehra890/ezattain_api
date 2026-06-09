import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Request,
  HttpCode,
  HttpStatus,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiBody,
  ApiParam,
} from "@nestjs/swagger";
import { PassesService } from "./passes.service";
import { CreateClientPassDto } from "./dto/create-client-pass.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Passes")
@ApiBearerAuth()
@Controller("passes")
export class PassesController {
  constructor(private readonly passesService: PassesService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a temporary pass for a client (shelter or staff only)",
  })
  @ApiBody({ type: CreateClientPassDto })
  @ApiResponse({ status: 201, description: "Pass created successfully" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Only shelter or staff can create passes",
  })
  async create(
    @Body() createClientPassDto: CreateClientPassDto,
    @Request() req: any,
  ) {
    if (req.user?.role !== "shelter" && req.user?.role !== "staff") {
      throw new ForbiddenException(
        "Only shelter or staff can create a client pass",
      );
    }
    const shelterId = req.user?.shelterId;
    if (!shelterId)
      throw new BadRequestException("Shelter ID not found in token");
    return this.passesService.create(createClientPassDto, shelterId);
  }

  @Get("client/:idOrEnrollId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get pass history for a client by MongoDB ObjectId or enroll ID",
  })
  @ApiParam({
    name: "idOrEnrollId",
    description: "Client MongoDB ObjectId or numeric enroll ID",
    example: "102333",
  })
  @ApiResponse({
    status: 200,
    description: "Array of pass records for the client",
  })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getPassHistoryByClientOrEnrollId(
    @Param("idOrEnrollId") idOrEnrollId: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    return this.passesService.findByClientIdOrEnrollId(idOrEnrollId, shelterId);
  }

  @Get("enroll/:enrollId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get pass history for a client by enroll ID" })
  @ApiParam({
    name: "enrollId",
    description: "Numeric client enroll ID",
    example: "1001",
  })
  @ApiResponse({
    status: 200,
    description: "Array of pass records for the enroll ID",
  })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getPassHistoryByEnrollId(
    @Param("enrollId") enrollId: string,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    return this.passesService.findByEnrollId(Number(enrollId), shelterId);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "List all passes for the current shelter. Each pass includes isExpired flag.",
  })
  @ApiResponse({
    status: 200,
    description: "Array of pass records with isExpired computed field",
  })
  @ApiResponse({ status: 400, description: "Shelter ID missing" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(@Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    if (!shelterId && !isAdminRole(userRole))
      throw new BadRequestException("Shelter ID not found in token");
    return this.passesService.findAllByShelter(shelterId);
  }
}
