import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  Request,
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
  ApiQuery,
} from "@nestjs/swagger";
import { SheltersService } from "./shelters.service";
import { CreateShelterDto } from "./dto/create-shelter.dto";
import { UpdateShelterCredentialsDto } from "./dto/update-shelter-credentials.dto";
import { UpdateShelterProfileDto } from "./dto/update-shelter-profile.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Shelters")
@ApiBearerAuth()
@Controller("shelters")
export class SheltersController {
  private readonly logger = new Logger(SheltersController.name);

  constructor(private readonly sheltersService: SheltersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a new shelter (admin only)" })
  @ApiBody({ type: CreateShelterDto })
  @ApiResponse({ status: 201, description: "Shelter created successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Request() req: any,
    @Body() createShelterDto: CreateShelterDto,
  ) {
    try {
      this.logger.log(
        `[POST /api/shelters] Received request: ${JSON.stringify(createShelterDto)}`,
      );
      // Auto-assign companyId when a company user creates a shelter
      if (
        req.user?.role === "company" &&
        req.user?.userId &&
        !createShelterDto.companyId
      ) {
        createShelterDto.companyId = req.user.userId;
      }
      const result = await this.sheltersService.create(createShelterDto, {
        actorRole: req.user?.role,
      });
      this.logger.log(
        `[POST /api/shelters] Success: ${JSON.stringify(result)}`,
      );
      return result;
    } catch (error) {
      this.logger.error(
        `[POST /api/shelters] Controller error: ${error.message}`,
        error.stack,
      );
      this.logger.error(
        `[POST /api/shelters] Error details: ${JSON.stringify({
          name: error.name,
          message: error.message,
          statusCode: error.statusCode,
          stack: error.stack,
        })}`,
      );
      throw error;
    }
  }

  @Get()
  @ApiOperation({
    summary:
      "List shelters – admin gets all (paginated), shelter/staff get their own",
  })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by name or code",
  })
  @ApiQuery({
    name: "organisationId",
    required: false,
    description: "Filter by organisation ID",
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
  @ApiQuery({
    name: "requireCredentials",
    required: false,
    example: false,
    description: "Only return shelters with token and customerId configured",
  })
  @ApiResponse({
    status: 200,
    description:
      "Paginated list of shelters or flat array when noPagination=true",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("search") search?: string,
    @Query("organisationId") organisationId?: string,
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
    @Query("noPagination") noPaginationParam?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("requireCredentials") requireCredentialsParam?: string,
  ) {
    const userRole = req.user?.role;
    const shelterId = req.user?.shelterId;

    // console.log("Loggedin User", req.user);
    // console.log("shelterId", shelterId);

    const page = parseInt(pageParam || "1", 10);
    const limit = parseInt(limitParam || "10", 10);
    const noPagination = noPaginationParam === "true";
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";
    const requireCredentials = requireCredentialsParam === "true";

    if (isAdminRole(userRole)) {
      return this.sheltersService.findAll(
        search,
        organisationId,
        page,
        limit,
        noPagination,
        sortBy,
        sortDir,
        undefined,
        requireCredentials,
      );
    }

    if (userRole === "company") {
      const companyId = req.user?.userId;
      if (!companyId) {
        throw new BadRequestException("Company ID not found in token");
      }
      return this.sheltersService.findAll(
        search,
        organisationId,
        page,
        limit,
        noPagination,
        sortBy,
        sortDir,
        companyId,
        requireCredentials,
      );
    }

    if (userRole === "shelter") {
      if (!shelterId) {
        throw new BadRequestException("Shelter ID not found in token");
      }
      const shelter = await this.sheltersService.findOne(shelterId);
      return shelter
        ? { data: [shelter], total: 1, page: 1, limit }
        : { data: [], total: 0, page: 1, limit };
    }

    if (userRole === "staff") {
      if (!shelterId) {
        throw new BadRequestException("Shelter ID not found in token");
      }
      const shelter = await this.sheltersService.findOne(shelterId);
      return shelter
        ? { data: [shelter], total: 1, page: 1, limit }
        : { data: [], total: 0, page: 1, limit };
    }

    return { data: [], total: 0, page: 1, limit };
  }

  @Get("by-company")
  @ApiOperation({ summary: "List facilities for a company (admin only)" })
  @ApiQuery({ name: "companyId", required: true, description: "Company UUID" })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by name or code",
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
  @ApiQuery({
    name: "requireCredentials",
    required: false,
    example: false,
    description: "Only return shelters with token and customerId configured",
  })
  @ApiResponse({ status: 200, description: "Facilities for the given company" })
  @ApiResponse({ status: 400, description: "Missing companyId" })
  @ApiResponse({ status: 403, description: "Forbidden – admin only" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCompany(
    @Request() req: any,
    @Query("companyId") companyId?: string,
    @Query("search") search?: string,
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
    @Query("noPagination") noPaginationParam?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("requireCredentials") requireCredentialsParam?: string,
  ) {
    if (!isAdminRole(req.user?.role, req.user?.customRole)) {
      throw new ForbiddenException(
        "Only admin users can list facilities by company",
      );
    }
    if (!companyId?.trim()) {
      throw new BadRequestException("companyId query parameter is required");
    }

    const page = parseInt(pageParam || "1", 10);
    const limit = parseInt(limitParam || "10", 10);
    const noPagination = noPaginationParam === "true";
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";
    const requireCredentials = requireCredentialsParam === "true";

    return this.sheltersService.findAll(
      search,
      undefined,
      page,
      limit,
      noPagination,
      sortBy,
      sortDir,
      companyId.trim(),
      requireCredentials,
    );
  }

  @Get("my-facilities")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "List facilities assigned to the logged-in staff user (from employee_facilities)",
  })
  @ApiQuery({
    name: "requireCredentials",
    required: false,
    example: false,
    description: "Only return facilities with token and customerId configured",
  })
  @ApiResponse({
    status: 200,
    description: "Facilities assigned to the staff user",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Staff only" })
  async findMyFacilities(
    @Request() req: any,
    @Query("requireCredentials") requireCredentialsParam?: string,
  ) {
    const userRole = req.user?.role;
    const userId = req.user?.userId;

    if (userRole !== "staff") {
      throw new ForbiddenException(
        "Only staff users can access their assigned facilities",
      );
    }
    if (!userId) {
      throw new BadRequestException("User ID not found in token");
    }

    const requireCredentials = requireCredentialsParam === "true";
    const data = await this.sheltersService.findStaffFacilities(
      userId,
      requireCredentials,
    );
    return { data, total: data.length };
  }

  @Get("me")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get own shelter profile (shelter role only)" })
  @ApiResponse({ status: 200, description: "Shelter profile data" })
  @ApiResponse({
    status: 400,
    description: "Only shelter users can access this endpoint",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getShelterData(@Request() req: any) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== "shelter") {
      throw new BadRequestException(
        "Only shelter users can access this endpoint",
      );
    }

    if (!userEmail) {
      throw new BadRequestException("Email not found in token");
    }

    return this.sheltersService.getShelterData(userEmail);
  }

  @Patch("me")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update own shelter profile (shelter role only)" })
  @ApiBody({ type: UpdateShelterProfileDto })
  @ApiResponse({
    status: 200,
    description: "Shelter profile updated successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Validation error or not a shelter user",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateShelterProfile(
    @Request() req: any,
    @Body() updateProfileDto: UpdateShelterProfileDto,
  ) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== "shelter") {
      throw new BadRequestException(
        "Only shelter users can update their profile",
      );
    }

    if (!userEmail) {
      throw new BadRequestException("Email not found in token");
    }

    return this.sheltersService.updateShelterProfile(
      userEmail,
      updateProfileDto,
    );
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a shelter by ID" })
  @ApiParam({ name: "id", description: "Shelter UUID" })
  @ApiResponse({ status: 200, description: "Shelter object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(@Param("id") id: string) {
    return this.sheltersService.findOne(id);
  }

  @Get("code/:code")
  @ApiOperation({ summary: "Get a shelter by its short code" })
  @ApiParam({
    name: "code",
    description: "Shelter short code (e.g. SH01)",
    example: "SH01",
  })
  @ApiResponse({ status: 200, description: "Shelter object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCode(@Param("code") code: string) {
    return this.sheltersService.findByCode(code);
  }

  @Get("check-code/:code")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check if a facility code (Facility ID) is already taken",
  })
  @ApiParam({
    name: "code",
    description: "3-digit facility code to check",
    example: "001",
  })
  @ApiQuery({
    name: "excludeId",
    required: false,
    description: "Shelter UUID to exclude from the check (for edit mode)",
  })
  @ApiResponse({
    status: 200,
    description: "{ available: boolean, conflictName?: string }",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async checkCode(
    @Param("code") code: string,
    @Query("excludeId") excludeId?: string,
  ) {
    return this.sheltersService.checkCodeAvailability(code, excludeId);
  }

  @Put(":id/credentials")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Update shelter login email and password (admin only)",
  })
  @ApiParam({ name: "id", description: "Shelter UUID" })
  @ApiBody({ type: UpdateShelterCredentialsDto })
  @ApiResponse({ status: 200, description: "Credentials updated successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateCredentials(
    @Param("id") id: string,
    @Body() updateCredentialsDto: UpdateShelterCredentialsDto,
  ) {
    return this.sheltersService.updateCredentials(id, updateCredentialsDto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Soft-delete a shelter – sets isDeleted to true (admin or owning company)",
  })
  @ApiParam({ name: "id", description: "Shelter UUID" })
  @ApiResponse({ status: 200, description: "Shelter deactivated successfully" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async softDelete(@Request() req: any, @Param("id") id: string) {
    const userRole = req.user?.role;
    const companyId = userRole === "company" ? req.user?.userId : undefined;
    if (userRole !== "admin" && userRole !== "company") {
      throw new ForbiddenException(
        "You do not have permission to delete this facility",
      );
    }
    return this.sheltersService.softDelete(id, companyId);
  }
}
