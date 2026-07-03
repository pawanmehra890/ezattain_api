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
import { IsOptional, IsString } from "class-validator";
import { EmployeesService } from "./employees.service";
import { EmployeesVerificationService } from "./employees-verification.service";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";
import { UpdateEmployeeProfileDto } from "./dto/update-employee-profile.dto";
import { EmployeesUploadExcelDto } from "./dto/upload-excel.dto";
import {
  EmployeePhoneOtpSendDto,
  EmployeePhoneOtpVerifyDto,
  EmployeeEmailVerificationSendDto,
} from "./dto/employee-verification.dto";
import { isAdminRole } from "../../common/utils/role.utils";
import { resolveListScope } from "../../common/utils/company-scope.utils";
import { Public } from "../../common/decorators/public.decorator";
import { ApiErrorHandler } from "../../common/utils/api-error-handler";

class AssignRoleDto {
  @IsOptional()
  @IsString()
  customRole?: string | null;
}

@ApiTags("Employees")
@ApiBearerAuth()
@Controller("employees")
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly employeesVerificationService: EmployeesVerificationService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Create a new employee. shelterId taken from payload; falls back to token.",
  })
  @ApiBody({ type: CreateEmployeeDto })
  @ApiResponse({ status: 201, description: "Employee created successfully" })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing or validation error",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async create(
    @Body() createEmployeeDto: CreateEmployeeDto,
    @Request() req: any,
  ) {
    // Prefer shelterId from payload, fall back to token
    const shelterId =
      (createEmployeeDto as any).shelterId || req.user?.shelterId;
    if (!shelterId) {
      throw new BadRequestException(
        "Shelter ID is required (provide in payload or use a shelter token)",
      );
    }
    return this.employeesService.create(createEmployeeDto, shelterId, req.user);
  }

  @Get()
  @ApiOperation({
    summary:
      "List employees – shelter/staff see their own shelter; admin can filter by shelterId",
  })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID (admin only)",
  })
  @ApiQuery({
    name: "departmentId",
    required: false,
    description: "Filter by department ID",
  })
  @ApiQuery({
    name: "search",
    required: false,
    description: "Search by name, email, or phone",
  })
  @ApiQuery({
    name: "isDeleted",
    required: false,
    example: "false",
    description: "Show only soft-deleted employees (admin only)",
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
  @ApiResponse({ status: 200, description: "Paginated list of employees" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findAll(
    @Request() req: any,
    @Query("shelterId") shelterIdParam?: string,
    @Query("departmentId") departmentIdParam?: string,
    @Query("search") search?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string,
    @Query("isDeleted") isDeletedParam?: string,
    @Query("page") pageParam?: string,
    @Query("limit") limitParam?: string,
  ) {
    const tokenShelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = isAdminRole(userRole);

    const page = parseInt(pageParam || "1", 10);
    const limit = parseInt(limitParam || "10", 10);

    const onlyDeleted = isDeletedParam === "true";

    const validSortOrder =
      sortOrder === "ASC" || sortOrder === "DESC" ? sortOrder : "DESC";

    if (userRole === "company") {
      const scope = resolveListScope(
        userRole,
        req.user?.userId,
        tokenShelterId,
        shelterIdParam,
      );
      // Always use findAllByCompany — it handles both shelterId+companyId and companyId-only cases
      return this.employeesService.findAllByCompany(
        req.user.userId,
        departmentIdParam,
        onlyDeleted,
        search,
        page,
        limit,
        sortBy,
        validSortOrder,
        scope.shelterId, // undefined = all company shelters; set = scoped to that shelter
      );
    }

    if (tokenShelterId) {
      return this.employeesService.findByShelter(
        tokenShelterId,
        departmentIdParam,
        onlyDeleted,
        search,
        page,
        limit,
        sortBy,
        validSortOrder,
      );
    }

    return this.employeesService.findAll(
      shelterIdParam,
      departmentIdParam,
      onlyDeleted,
      search,
      page,
      limit,
      sortBy,
      validSortOrder,
    );
  }

  @Get("me")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Get own employee profile (staff/employee role only)",
  })
  @ApiResponse({ status: 200, description: "Employee profile data" })
  @ApiResponse({
    status: 400,
    description: "Only employee users can access this endpoint",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getEmployeeData(@Request() req: any) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== "staff") {
      throw new BadRequestException(
        "Only employee users can access this endpoint",
      );
    }

    if (!userEmail) {
      throw new BadRequestException("Email not found in token");
    }

    return this.employeesService.getEmployeeData(userEmail);
  }

  @Get("active-emails")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Get all active employee emails (admin only)" })
  @ApiQuery({
    name: "shelterId",
    required: false,
    description: "Filter by shelter ID",
  })
  @ApiResponse({
    status: 200,
    description: "Array of active employee email addresses",
  })
  @ApiResponse({
    status: 400,
    description: "Only admin can access active employee emails",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async getActiveEmployeeEmails(
    @Request() req: any,
    @Query("shelterId") shelterId?: string,
  ) {
    const userRole = req.user?.role;
    // if (!isAdminRole(userRole)) {
    //   throw new BadRequestException('Only admin can access active employee emails');
    // }
    return this.employeesService.getActiveEmployeeEmails(shelterId);
  }

  @Get("verify-email")
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify employee email from link token (public)" })
  @ApiQuery({
    name: "token",
    required: true,
    description: "Email verification token",
  })
  @ApiResponse({ status: 200, description: "Email verified successfully" })
  async verifyEmployeeEmail(@Query("token") token: string) {
    try {
      return await this.employeesVerificationService.verifyEmployeeEmail(token);
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("phone-otp/send")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Send SMS OTP to verify an employee phone number" })
  @ApiBody({ type: EmployeePhoneOtpSendDto })
  async sendEmployeePhoneOtp(@Body() dto: EmployeePhoneOtpSendDto) {
    try {
      return await this.employeesVerificationService.sendEmployeePhoneOtp(
        dto.phone,
        dto.countryCode,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("phone-otp/verify")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Verify employee SMS OTP from the Verify Employee wizard",
  })
  @ApiBody({ type: EmployeePhoneOtpVerifyDto })
  async verifyEmployeePhoneOtp(@Body() dto: EmployeePhoneOtpVerifyDto) {
    try {
      return await this.employeesVerificationService.verifyEmployeePhoneOtp(
        dto.employeeId,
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
  @ApiOperation({
    summary: "Send WhatsApp OTP to verify an employee WhatsApp number",
  })
  @ApiBody({ type: EmployeePhoneOtpSendDto })
  async sendEmployeeWhatsappOtp(@Body() dto: EmployeePhoneOtpSendDto) {
    try {
      return await this.employeesVerificationService.sendEmployeeWhatsappOtp(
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
    summary: "Verify employee WhatsApp OTP from the Verify Employee wizard",
  })
  @ApiBody({ type: EmployeePhoneOtpVerifyDto })
  async verifyEmployeeWhatsappOtp(@Body() dto: EmployeePhoneOtpVerifyDto) {
    try {
      return await this.employeesVerificationService.verifyEmployeeWhatsappOtp(
        dto.employeeId,
        dto.phone,
        dto.countryCode,
        dto.otp,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Post("email-verification/send")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Send employee email verification link" })
  @ApiBody({ type: EmployeeEmailVerificationSendDto })
  async sendEmployeeEmailVerification(
    @Body() dto: EmployeeEmailVerificationSendDto,
  ) {
    try {
      return await this.employeesVerificationService.sendEmployeeEmailVerificationById(
        dto.employeeId,
        dto.email,
      );
    } catch (error) {
      throw ApiErrorHandler.handleSyncError(error);
    }
  }

  @Get("email/:email")
  @ApiOperation({ summary: "Find an employee by email address" })
  @ApiParam({
    name: "email",
    description: "Employee email address",
    example: "john.doe@shelter.org",
  })
  @ApiResponse({ status: 200, description: "Employee object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByEmail(@Param("email") email: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = isAdminRole(userRole);
    return this.employeesService.findByEmail(email, shelterId, isAdmin);
  }

  @Get("phone/:phone")
  @ApiOperation({ summary: "Find an employee by phone number" })
  @ApiParam({
    name: "phone",
    description: "Employee phone number",
    example: "+1-555-0100",
  })
  @ApiResponse({ status: 200, description: "Employee object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findByPhone(@Param("phone") phone: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = isAdminRole(userRole);
    return this.employeesService.findByPhone(phone, shelterId, isAdmin);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get an employee by ID" })
  @ApiParam({ name: "id", description: "Employee UUID" })
  @ApiResponse({ status: 200, description: "Employee object" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async findOne(@Param("id") id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = isAdminRole(userRole);
    return this.employeesService.findOne(id, shelterId, isAdmin);
  }

  @Post("bulk-upload")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Bulk-create employees from a Base64-encoded Excel file (shelter role only)",
  })
  @ApiBody({ type: EmployeesUploadExcelDto })
  @ApiResponse({
    status: 200,
    description: "Bulk upload result with created/skipped counts",
  })
  @ApiResponse({
    status: 400,
    description: "Shelter ID missing from token or invalid file",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async bulkUpload(
    @Body() uploadExcelDto: EmployeesUploadExcelDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    if (!shelterId) {
      throw new Error(
        "Shelter ID not found in token. Only shelter users can upload employees.",
      );
    }
    return this.employeesService.bulkUpload(
      uploadExcelDto,
      shelterId,
      req.user,
    );
  }

  @Patch("me")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Update own employee profile (staff/employee role only)",
  })
  @ApiBody({ type: UpdateEmployeeProfileDto })
  @ApiResponse({
    status: 200,
    description: "Employee profile updated successfully",
  })
  @ApiResponse({
    status: 400,
    description: "Validation error or not an employee user",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateEmployeeProfile(
    @Request() req: any,
    @Body() updateProfileDto: UpdateEmployeeProfileDto,
  ) {
    const userRole = req.user?.role;
    const userEmail = req.user?.email;

    if (userRole !== "staff") {
      throw new BadRequestException(
        "Only employee users can update their profile",
      );
    }

    if (!userEmail) {
      throw new BadRequestException("Email not found in token");
    }

    return this.employeesService.updateEmployeeProfile(
      userEmail,
      updateProfileDto,
    );
  }

  @Patch(":id/assign-role")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Assign or remove a role for an employee (shelter/admin)",
  })
  @ApiParam({ name: "id", description: "Employee UUID" })
  @ApiBody({
    schema: {
      properties: {
        customRole: { type: "string", nullable: true, example: "Supervisor" },
      },
    },
  })
  @ApiResponse({ status: 200, description: "Role assigned successfully" })
  @ApiResponse({ status: 404, description: "Employee not found" })
  async assignRole(
    @Param("id") id: string,
    @Body() body: AssignRoleDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    const userRole = req.user?.role;
    const isAdmin = isAdminRole(userRole);
    return this.employeesService.assignRole(
      id,
      body.customRole ?? null,
      isAdmin ? undefined : shelterId,
    );
  }

  @Put(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Update an employee by ID (shelter updates own; admin updates any)",
  })
  @ApiParam({ name: "id", description: "Employee UUID" })
  @ApiBody({ type: UpdateEmployeeDto })
  @ApiResponse({ status: 200, description: "Employee updated successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async update(
    @Param("id") id: string,
    @Body() updateEmployeeDto: UpdateEmployeeDto,
    @Request() req: any,
  ) {
    const shelterId = req.user?.shelterId;
    return this.employeesService.update(id, updateEmployeeDto, shelterId);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Soft-delete an employee (shelter deletes own; admin deletes any)",
  })
  @ApiParam({ name: "id", description: "Employee UUID" })
  @ApiResponse({
    status: 200,
    description: "Employee soft-deleted successfully",
  })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async softDelete(@Param("id") id: string, @Request() req: any) {
    const shelterId = req.user?.shelterId;
    return this.employeesService.softDelete(id, shelterId);
  }
}
