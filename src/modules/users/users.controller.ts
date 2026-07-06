import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  Request,
  HttpCode,
  HttpStatus,
  HttpException,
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
import { UsersService } from "./users.service";
import { UsersClientVerificationService } from "./users-client-verification.service";
import { UsersCronService } from "./users-cron.service";
import { CreateUserDto } from "./dto/create-user.dto";
import { BulkCreateUserDto } from "./dto/bulk-create-user.dto";
import { AddUserDto } from "./dto/add-user.dto";
import { RemoveUserDto } from "./dto/remove-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UsersUploadExcelDto } from "./dto/upload-excel.dto";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";
import { Public } from "../../common/decorators/public.decorator";
import {
  ClientPhoneOtpSendDto,
  ClientPhoneOtpVerifyDto,
  ClientEmailVerificationSendDto,
} from "./dto/client-phone-otp.dto";
import { InactivateUserDto } from "./dto/inactivate-user.dto";

@ApiTags("Clients (Users)")
@ApiBearerAuth()
@Controller("clients")
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly usersCronService: UsersCronService,
    private readonly usersClientVerificationService: UsersClientVerificationService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Create a single client/user record (internal sync use)",
  })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: "User created successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(@Body() createUserDto: CreateUserDto, @Request() req?: any) {
    return this.usersService.create(createUserDto, req?.user);
  }

  @Post("bulk")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Bulk-create client/user records (internal sync use)",
  })
  @ApiBody({ type: BulkCreateUserDto })
  @ApiResponse({ status: 200, description: "Users created successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkCreate(
    @Body() bulkCreateDto: BulkCreateUserDto,
    @Request() req?: any,
  ) {
    return this.usersService.bulkCreate(bulkCreateDto, req?.user);
  }

  @Get()
  @ApiOperation({
    summary:
      "List clients – admin sees all (optional filters); shelter/staff see their own shelter",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin only)",
  })
  @ApiQuery({
    name: "clientId",
    required: false,
    description: "Filter by client ID",
  })
  @ApiQuery({
    name: "mobile",
    required: false,
    description: "Filter by mobile number",
  })
  @ApiQuery({
    name: "roomNumber",
    required: false,
    description: "Filter by room number",
  })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by name, enrollId, or staffNumber",
  })
  @ApiQuery({
    name: "pageNum",
    required: false,
    example: 1,
    description: "Page number (default: 1)",
  })
  @ApiQuery({
    name: "limit",
    required: false,
    example: 50,
    description: "Results per page (default: 50)",
  })
  @ApiQuery({
    name: "isActive",
    required: false,
    example: "false",
    description:
      "Filter by active status (default: active only; use false for inactive clients)",
  })
  @ApiResponse({ status: 200, description: "Paginated list of clients" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing from token or invalid role",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
    @Query("clientId") clientId?: string,
    @Query("mobile") mobile?: string,
    @Query("roomNumber") roomNumber?: string,
    @Query("search") search?: string,
    @Query("pageNum") pageNum?: string,
    @Query("limit") limit?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("isActive") isActiveParam?: string,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;

    const page = pageNum ? parseInt(pageNum, 10) : 1;
    const limitNum = limit ? parseInt(limit, 10) : 50;
    const sortDir = sortOrder === "ASC" ? "ASC" : "DESC";
    const isActive = isActiveParam === "false" ? false : undefined;

    if (isAdminRole(userRole)) {
      return this.usersService.findAll(
        { shelterId: shelterIdParam },
        clientId,
        mobile,
        roomNumber,
        search,
        page,
        limitNum,
        sortBy,
        sortDir,
        isActive,
      );
    }

    if (userRole === "company") {
      const scope = resolveListScope(
        userRole,
        req.user?.userId,
        tokenShelterId,
        shelterIdParam,
      );
      return this.usersService.findAll(
        scope,
        clientId,
        mobile,
        roomNumber,
        search,
        page,
        limitNum,
        sortBy,
        sortDir,
        isActive,
      );
    }

    if (!tokenShelterId) {
      throw new BadRequestException("Shelter ID not found in token");
    }

    if (userRole === "staff") {
      return this.usersService.findByShelter(
        tokenShelterId,
        clientId,
        mobile,
        roomNumber,
        search,
        page,
        limitNum,
        sortBy,
        sortDir,
        isActive,
      );
    } else if (userRole === "shelter") {
      return this.usersService.findByShelter(
        tokenShelterId,
        clientId,
        mobile,
        roomNumber,
        search,
        page,
        limitNum,
        sortBy,
        sortDir,
        isActive,
      );
    }

    throw new BadRequestException("Invalid user role");
  }

  @Get("verify-email")
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify client email from link token (public)" })
  @ApiQuery({
    name: "token",
    required: true,
    description: "Email verification token",
  })
  @ApiResponse({ status: 200, description: "Email verified successfully" })
  @ApiResponse({ status: 400, description: "Invalid or expired token" })
  async verifyClientEmail(@Query("token") token: string) {
    try {
      return await this.usersClientVerificationService.verifyClientEmail(token);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Get("enroll/:enrollId")
  @ApiOperation({ summary: "Find a client by enroll ID" })
  @ApiParam({
    name: "enrollId",
    description: "Client enroll ID",
    example: "1001",
  })
  @ApiResponse({ status: 200, description: "Client object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByEnrollId(@Param("enrollId") enrollId: string) {
    return this.usersService.findByEnrollId(enrollId);
  }

  @Get("customer/:customerId")
  @ApiOperation({ summary: "Find a client by customer ID" })
  @ApiParam({
    name: "customerId",
    description: "Numeric customer ID",
    example: "42",
  })
  @ApiResponse({ status: 200, description: "Client object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByCustomerId(@Param("customerId") customerId: string) {
    return this.usersService.findByCustomerId(parseInt(customerId, 10));
  }

  @Get("department/:departmentId")
  @ApiOperation({ summary: "Find clients by department ID" })
  @ApiParam({
    name: "departmentId",
    description: "Numeric department ID",
    example: "3",
  })
  @ApiResponse({
    status: 200,
    description: "List of clients in the department",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByDepartmentId(@Param("departmentId") departmentId: string) {
    return this.usersService.findByDepartmentId(parseInt(departmentId, 10));
  }

  @Get("staff-number/:staffNumber")
  @ApiOperation({ summary: "Find a client by staff number" })
  @ApiParam({
    name: "staffNumber",
    description: "Staff number string",
    example: "STF-0042",
  })
  @ApiResponse({ status: 200, description: "Client object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByStaffNumber(@Param("staffNumber") staffNumber: string) {
    return this.usersService.findByStaffNumber(staffNumber);
  }

  @Get("bed-history/client/:clientId")
  @ApiOperation({
    summary:
      "Get bed assignment history for a client (admin/shelter/staff/company)",
  })
  @ApiParam({
    name: "clientId",
    description: "Client UUID or ID",
    example: "client-uuid-1234",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID for company/admin users",
  })
  @ApiResponse({ status: 200, description: "Array of bed history records" })
  @ApiResponse({
    status: 400,
    description: "Insufficient role or missing shelter ID",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getBedHistoryByClientId(
    @Param("clientId") clientId: string,
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam,
    );

    if (
      !isAdminRole(userRole) &&
      userRole !== "shelter" &&
      userRole !== "staff" &&
      userRole !== "company"
    ) {
      throw new BadRequestException(
        "Only admin, company, shelter, and staff users can access bed history",
      );
    }

    return this.usersService.getBedHistoryByClientId(clientId, scope.shelterId);
  }

  @Get("bed-history/enroll/:enrollId")
  @ApiOperation({
    summary:
      "Get bed assignment history for a client by enroll ID (admin/shelter/staff/company)",
  })
  @ApiParam({
    name: "enrollId",
    description: "Client enroll ID",
    example: "1001",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Override shelter ID for company/admin users",
  })
  @ApiResponse({ status: 200, description: "Array of bed history records" })
  @ApiResponse({
    status: 400,
    description: "Insufficient role or missing shelter ID",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getBedHistoryByEnrollId(
    @Param("enrollId") enrollId: string,
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
  ) {
    const userRole = req.user?.role;
    const tokenShelterId = req.user?.shelterId;
    const scope = resolveListScope(
      userRole,
      req.user?.userId,
      tokenShelterId,
      shelterIdParam,
    );

    if (
      !isAdminRole(userRole) &&
      userRole !== "shelter" &&
      userRole !== "staff" &&
      userRole !== "company"
    ) {
      throw new BadRequestException(
        "Only admin, company, shelter, and staff users can access bed history",
      );
    }

    return this.usersService.getBedHistoryByEnrollId(enrollId, scope.shelterId);
  }

  @Get(":id")
  @ApiOperation({ summary: "Find a client by numeric ID" })
  @ApiParam({ name: "id", description: "Numeric user/client ID", example: "5" })
  @ApiResponse({ status: 200, description: "Client object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findById(@Param("id") id: string) {
    return this.usersService.findById(parseInt(id, 10));
  }

  @Post("sync-now")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary:
      "Manually trigger a data sync from the external attendance device API",
  })
  @ApiResponse({ status: 202, description: "Sync started in background" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async syncNow(@Request() req: any) {
    const shelterId: string | undefined =
      req?.user?.shelterId || req?.body?.shelterId || undefined;
    const userId: string | undefined = req?.user?.userId || undefined;
    try {
      await this.usersCronService.triggerSync(shelterId, userId);
      return { message: "Users sync completed", status: "success" };
    } catch (err: any) {
      if (
        err?.message?.includes("400005") ||
        err?.message?.toLowerCase().includes("rate limit") ||
        err?.message?.toLowerCase().includes("too many requests")
      ) {
        throw new HttpException(
          "Yunatt rate limit hit — please wait 60 seconds before retrying.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (
        err?.message?.includes("already running") ||
        err?.message?.includes("skipping")
      ) {
        throw new HttpException(
          "Sync is already running — please wait for it to complete.",
          HttpStatus.CONFLICT,
        );
      }
      throw new HttpException(
        err?.message || "Sync failed",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @Post("client-phone-otp/send")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Send OTP to verify a client phone number before add/update",
  })
  @ApiBody({ type: ClientPhoneOtpSendDto })
  @ApiResponse({ status: 200, description: "OTP sent successfully" })
  @ApiResponse({ status: 400, description: "Validation or SMS error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async sendClientPhoneOtp(@Body() dto: ClientPhoneOtpSendDto) {
    try {
      return await this.usersClientVerificationService.sendClientPhoneOtp(
        dto.phone,
        dto.countryCode,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("client-phone-otp/verify")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Verify a client phone (SMS) OTP from the Verify Client wizard",
  })
  @ApiBody({ type: ClientPhoneOtpVerifyDto })
  @ApiResponse({ status: 200, description: "OTP verified successfully" })
  @ApiResponse({ status: 400, description: "Invalid or expired OTP" })
  async verifyClientPhoneOtp(@Body() dto: ClientPhoneOtpVerifyDto) {
    try {
      return await this.usersClientVerificationService.verifyClientPhoneOtp(
        dto.enrollId,
        dto.phone,
        dto.countryCode,
        dto.otp,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("whatsapp-otp/send")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Send a verification OTP to a client via WhatsApp" })
  @ApiBody({ type: ClientPhoneOtpSendDto })
  @ApiResponse({ status: 200, description: "WhatsApp OTP sent successfully" })
  @ApiResponse({ status: 400, description: "Validation or WhatsApp error" })
  async sendClientWhatsappOtp(@Body() dto: ClientPhoneOtpSendDto) {
    try {
      return await this.usersClientVerificationService.sendClientWhatsappOtp(
        dto.phone,
        dto.countryCode,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("whatsapp-otp/verify")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Verify a client WhatsApp OTP from the Verify Client wizard",
  })
  @ApiBody({ type: ClientPhoneOtpVerifyDto })
  @ApiResponse({
    status: 200,
    description: "WhatsApp OTP verified successfully",
  })
  @ApiResponse({ status: 400, description: "Invalid or expired OTP" })
  async verifyClientWhatsappOtp(@Body() dto: ClientPhoneOtpVerifyDto) {
    try {
      return await this.usersClientVerificationService.verifyClientWhatsappOtp(
        dto.enrollId,
        dto.phone,
        dto.countryCode,
        dto.otp,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("email-otp/send")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Send the client email verification link from the Verify Client wizard",
  })
  @ApiBody({ type: ClientEmailVerificationSendDto })
  @ApiResponse({ status: 200, description: "Verification email sent" })
  @ApiResponse({ status: 400, description: "Validation or email error" })
  async sendClientEmailVerification(
    @Body() dto: ClientEmailVerificationSendDto,
  ) {
    try {
      return await this.usersClientVerificationService.sendClientEmailVerificationByEnrollId(
        dto.enrollId,
        dto.email,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("validate-add")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Validate new client data before phone OTP (uniqueness among active clients)",
  })
  @ApiBody({ type: AddUserDto })
  @ApiResponse({ status: 200, description: "Validation passed" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async validateClientForAdd(
    @Body() addUserDto: AddUserDto,
    @Request() req: any,
  ) {
    try {
      const userRole = req.user?.role;
      if (
        userRole !== "shelter" &&
        userRole !== "staff" &&
        userRole !== "company" &&
        !isAdminRole(userRole, req.user?.customRole)
      ) {
        throw new BadRequestException(
          "You do not have permission to add clients",
        );
      }

      const shelterId = addUserDto.shelterId || req.user?.shelterId;
      if (!shelterId) {
        throw new BadRequestException(
          "Shelter ID not found in token or payload",
        );
      }

      const companyId = userRole === "company" ? req.user?.userId : undefined;
      return await this.usersService.validateClientForAdd(
        addUserDto,
        shelterId,
        req.user,
        companyId,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("add")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Add / register a new client to the shelter (shelter/staff only)",
  })
  @ApiBody({ type: AddUserDto })
  @ApiResponse({ status: 201, description: "Client added successfully" })
  @ApiResponse({
    status: 400,
    description: "Role restriction or missing shelter ID",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async addUser(@Body() addUserDto: AddUserDto, @Request() req: any) {
    try {
      const shelterId = addUserDto.shelterId || req.user?.shelterId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;
      const companyId = req.user?.userId;

      if (
        userRole !== "shelter" &&
        userRole !== "staff" &&
        userRole !== "company" &&
        !isAdminRole(userRole, req.user?.customRole)
      ) {
        throw new BadRequestException(
          "Only Company, shelter, staff, and admin users can add users",
        );
      }

      if (!shelterId) {
        throw new BadRequestException(
          "Shelter ID not found in token or payload",
        );
      }

      return await this.usersService.addUser(
        addUserDto,
        shelterId,
        employeeId,
        req.user,
        companyId,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("inactivate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Inactivate a client (permanent — cannot be reactivated)",
  })
  @ApiBody({ type: InactivateUserDto })
  @ApiResponse({ status: 200, description: "Client inactivated successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async inactivateUser(@Body() dto: InactivateUserDto, @Request() req: any) {
    try {
      const userRole = req.user?.role;
      if (
        userRole !== "shelter" &&
        userRole !== "staff" &&
        userRole !== "company" &&
        !isAdminRole(userRole, req.user?.customRole)
      ) {
        throw new BadRequestException(
          "You do not have permission to inactivate clients",
        );
      }
      return await this.usersService.inactivateUser(dto.enrollId);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("remove")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Remove / discharge one or more clients by enroll ID array",
  })
  @ApiBody({ type: RemoveUserDto })
  @ApiResponse({ status: 200, description: "Clients removed successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async removeUser(@Body() removeUserDto: RemoveUserDto) {
    try {
      return await this.usersService.removeUser(removeUserDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("update")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Update a client record by enroll ID" })
  @ApiBody({ type: UpdateUserDto })
  @ApiResponse({ status: 200, description: "Client updated successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateUser(@Body() updateUserDto: UpdateUserDto) {
    try {
      return await this.usersService.updateUser(updateUserDto);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("bulk-upload")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Bulk-add clients from a Base64-encoded Excel file (shelter/staff only)",
  })
  @ApiBody({ type: UsersUploadExcelDto })
  @ApiResponse({
    status: 200,
    description: "Bulk upload result with created/skipped counts",
  })
  @ApiResponse({
    status: 400,
    description: "Role restriction, missing shelter ID, or invalid file",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkUpload(
    @Body() uploadExcelDto: UsersUploadExcelDto,
    @Request() req: any,
  ) {
    try {
      const shelterId = req.user?.shelterId;
      const employeeId = req.user?.employeeId;
      const userRole = req.user?.role;

      if (userRole !== "shelter" && userRole !== "staff") {
        throw new BadRequestException(
          "Only shelter and staff users can upload users",
        );
      }

      if (!shelterId) {
        throw new BadRequestException("Shelter ID not found in token");
      }

      return await this.usersService.bulkUpload(
        uploadExcelDto,
        shelterId,
        employeeId,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }
}
