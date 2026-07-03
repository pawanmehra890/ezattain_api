import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Req,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ForbiddenException,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { CouponsService } from "./coupons.service";
import { CreateCouponDto } from "./dto/create-coupon.dto";
import { UpdateCouponDto } from "./dto/update-coupon.dto";
import { ValidateCouponDto } from "./dto/validate-coupon.dto";
import { UseCouponDto } from "./dto/use-coupon.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@ApiTags("Coupons")
@ApiBearerAuth()
@Controller("coupons")
@UseGuards(JwtAuthGuard)
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles("admin", "team_member", "company")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Create a new coupon (admin/company)" })
  @ApiResponse({ status: 201, description: "Coupon created successfully" })
  @ApiResponse({ status: 400, description: "Validation error or code already exists" })
  async create(@Req() req: any, @Body() dto: CreateCouponDto) {
    const userRole = req.user?.role;
    // Enforce tenant isolation for company role
    if (userRole === "company") {
      dto.companyId = req.user?.userId;
    }
    return this.couponsService.create(dto);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles("admin", "team_member", "company")
  @ApiOperation({ summary: "List all coupons (admin sees all, company sees their own)" })
  @ApiQuery({ name: "companyId", required: false, description: "Filter by company ID (admin only)" })
  @ApiResponse({ status: 200, description: "List of coupons" })
  async findAll(@Req() req: any, @Query("companyId") companyIdQuery?: string) {
    const userRole = req.user?.role;
    let companyId: string | undefined;

    if (userRole === "company") {
      companyId = req.user?.userId;
    } else if (isAdminRole(userRole, req.user?.customRole)) {
      companyId = companyIdQuery;
    } else {
      throw new ForbiddenException("Only company portal or administration accounts can manage coupons.");
    }

    return this.couponsService.findAll(companyId);
  }

  @Get(":id")
  @UseGuards(RolesGuard)
  @Roles("admin", "team_member", "company")
  @ApiOperation({ summary: "Get a coupon by ID (admin/company)" })
  @ApiResponse({ status: 200, description: "Coupon details" })
  @ApiResponse({ status: 404, description: "Coupon not found" })
  async findOne(@Req() req: any, @Param("id") id: string) {
    const coupon = await this.couponsService.findOne(id);
    const userRole = req.user?.role;

    // Verify company tenant constraint
    if (userRole === "company" && coupon.companyId && coupon.companyId !== req.user?.userId) {
      throw new ForbiddenException("You do not have access to this coupon.");
    }

    return coupon;
  }

  @Put(":id")
  @UseGuards(RolesGuard)
  @Roles("admin", "team_member", "company")
  @ApiOperation({ summary: "Update a coupon by ID (admin/company)" })
  @ApiResponse({ status: 200, description: "Coupon updated successfully" })
  @ApiResponse({ status: 404, description: "Coupon not found" })
  async update(
    @Req() req: any,
    @Param("id") id: string,
    @Body() dto: UpdateCouponDto,
  ) {
    const coupon = await this.couponsService.findOne(id);
    const userRole = req.user?.role;

    // Verify company tenant constraint
    if (userRole === "company") {
      if (coupon.companyId && coupon.companyId !== req.user?.userId) {
        throw new ForbiddenException("You do not have access to this coupon.");
      }
      dto.companyId = req.user?.userId; // prevent company from reassignment
    }

    return this.couponsService.update(id, dto);
  }

  @Delete(":id")
  @UseGuards(RolesGuard)
  @Roles("admin", "team_member", "company")
  @ApiOperation({ summary: "Soft delete a coupon by ID (admin/company)" })
  @ApiResponse({ status: 200, description: "Coupon deleted successfully" })
  @ApiResponse({ status: 404, description: "Coupon not found" })
  async remove(@Req() req: any, @Param("id") id: string) {
    const coupon = await this.couponsService.findOne(id);
    const userRole = req.user?.role;

    // Verify company tenant constraint
    if (userRole === "company" && coupon.companyId && coupon.companyId !== req.user?.userId) {
      throw new ForbiddenException("You do not have access to this coupon.");
    }

    await this.couponsService.remove(id);
    return { message: "Coupon has been deleted successfully." };
  }

  @Post("validate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Validate a coupon code and get discount details" })
  @ApiResponse({ status: 200, description: "Coupon is valid, returns discount amount" })
  @ApiResponse({ status: 400, description: "Coupon is invalid or limits exceeded" })
  async validate(@Req() req: any, @Body() dto: ValidateCouponDto) {
    const userId = req.user?.userId;
    return this.couponsService.validateCoupon(dto.code, dto.orderAmount, userId);
  }

  @Post("use")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Record usage of a coupon code" })
  @ApiResponse({ status: 200, description: "Coupon usage recorded successfully" })
  @ApiResponse({ status: 400, description: "Coupon is invalid or limits exceeded" })
  async use(@Req() req: any, @Body() dto: UseCouponDto) {
    const userId = req.user?.userId;
    return this.couponsService.useCoupon(dto.code, dto.orderAmount, userId, dto.orderId);
  }
}
