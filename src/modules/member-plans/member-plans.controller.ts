import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Request,
  Headers,
} from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { JwtAuthGuard } from "../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../common/guards/roles.guard";
import { Roles } from "../../common/decorators/roles.decorator";
import { MemberPlansService } from "./member-plans.service";
import { PlanLimitsService } from "./plan-limits.service";
import { CreateMemberPlanDto } from "./dto/create-member-plan.dto";
import { UpdateMemberPlanDto } from "./dto/update-member-plan.dto";
import { CreateSubscriptionDto } from "./dto/create-subscription.dto";
import { CreatePlanFeatureDto } from "./dto/create-plan-feature.dto";
import { CompanySubscribeDto } from "./dto/company-subscribe.dto";

@ApiTags("Member Plans")
@ApiBearerAuth()
@Controller("member-plans")
@UseGuards(JwtAuthGuard)
export class MemberPlansController {
  constructor(
    private readonly svc: MemberPlansService,
    private readonly planLimitsService: PlanLimitsService,
  ) { }

  // Stats
  @Get("stats")
  @ApiOperation({ summary: "Get MRR / subscriber stats" })
  getStats() {
    return this.svc.getStats();
  }

  // Plans CRUD
  @Post("plans")
  @ApiOperation({ summary: "Create a new plan" })
  createPlan(@Body() dto: CreateMemberPlanDto) {
    return this.svc.createPlan(dto);
  }

  @Get("plans")
  @ApiOperation({ summary: "List all plans with subscriber counts" })
  findAllPlans() {
    return this.svc.findAllPlans();
  }

  @Get("plans/available")
  @UseGuards(RolesGuard)
  @Roles("company")
  @ApiOperation({
    summary: "List active plans available for company subscription",
  })
  findAvailablePlans() {
    return this.svc.findActivePlansForCompany();
  }

  @Get("company/limits")
  @UseGuards(RolesGuard)
  @Roles("company")
  @ApiOperation({
    summary: "Get plan limits and current usage for company resources",
  })
  getCompanyLimits(@Request() req: any) {
    const userId = req.user?.userId;
    return this.planLimitsService.getLimitsForCompany(userId);
  }

  @Get("company/subscription/history")
  @UseGuards(RolesGuard)
  @Roles("company")
  @ApiOperation({ summary: "Get company subscription history" })
  getCompanySubscriptionHistory(@Request() req: any) {
    const userId = req.user?.userId;
    return this.svc.getCompanySubscriptionHistory(userId);
  }

  @Get("company/subscription")
  @UseGuards(RolesGuard)
  @Roles("company", "staff")
  @ApiOperation({ summary: "Get current company subscription plan (company or staff)" })
  getCompanySubscription(@Request() req: any) {
    const role = req.user?.role;
    const userId = req.user?.userId;
    const shelterId = req.user?.shelterId;
    return this.svc.getCompanySubscription(userId, role, shelterId);
  }

  @Post("company/create-checkout-session")
  @UseGuards(RolesGuard)
  @Roles("company")
  @ApiOperation({ summary: "Create a Stripe hosted Checkout Session for subscription" })
  createCheckoutSession(
    @Body() dto: CompanySubscribeDto,
    @Request() req: any,
    @Headers("origin") origin: string,
    @Headers("referer") referer: string,
  ) {
    const userId = req.user?.userId;
    // Derive origin from request if header is missing (local dev scenarios)
    const resolvedOrigin = origin || (referer ? new URL(referer).origin : "http://localhost:3000");
    return this.svc.createCheckoutSession(userId, dto, resolvedOrigin);
  }

  @Post("company/subscribe")
  @UseGuards(RolesGuard)
  @Roles("company")
  @ApiOperation({ summary: "Company selects a subscription plan" })
  subscribeCompany(@Body() dto: CompanySubscribeDto, @Request() req: any) {
    const userId = req.user?.userId;
    return this.svc.subscribeCompany(userId, dto);
  }

  @Get("plans/:id")
  @ApiOperation({ summary: "Get a single plan" })
  findOnePlan(@Param("id") id: string) {
    return this.svc.findOnePlan(id);
  }

  @Patch("plans/:id")
  @ApiOperation({ summary: "Update a plan" })
  updatePlan(@Param("id") id: string, @Body() dto: UpdateMemberPlanDto) {
    return this.svc.updatePlan(id, dto);
  }

  @Delete("plans/:id")
  @ApiOperation({ summary: "Delete (soft) a plan" })
  deletePlan(@Param("id") id: string) {
    return this.svc.deletePlan(id);
  }

  // Subscriptions CRUD
  @Post("subscriptions")
  @ApiOperation({ summary: "Subscribe a shelter to a plan" })
  createSub(@Body() dto: CreateSubscriptionDto) {
    return this.svc.createSubscription(dto);
  }

  @Get("subscriptions")
  @ApiOperation({ summary: "List all subscriptions" })
  findAllSubs() {
    return this.svc.findAllSubscriptions();
  }

  @Patch("subscriptions/:id")
  @ApiOperation({ summary: "Update a subscription" })
  updateSub(@Param("id") id: string, @Body() dto: any) {
    return this.svc.updateSubscription(id, dto);
  }

  @Delete("subscriptions/:id")
  @ApiOperation({ summary: "Delete (soft) a subscription" })
  deleteSub(@Param("id") id: string) {
    return this.svc.deleteSubscription(id);
  }

  @Post("subscriptions/:id/payments")
  @ApiOperation({ summary: "Add a payment to a subscription" })
  addPayment(
    @Param("id") id: string,
    @Body() body: { amount: number; paymentMode: string; notes?: string; paymentDate?: string },
  ) {
    return this.svc.addPayment(id, body.amount, body.paymentMode, body.notes, body.paymentDate);
  }

  @Get("subscriptions/:id/payments")
  @ApiOperation({ summary: "Get payment history for a subscription" })
  getPaymentHistory(@Param("id") id: string) {
    return this.svc.getPaymentHistory(id);
  }

  // Master Features CRUD
  @Post("features")
  @ApiOperation({ summary: "Create a master feature" })
  createFeature(@Body() dto: CreatePlanFeatureDto) {
    return this.svc.createFeature(dto);
  }

  @Get("features")
  @ApiOperation({ summary: "List all master features" })
  findAllFeatures() {
    return this.svc.findAllFeatures();
  }

  @Patch("features/:id")
  @ApiOperation({ summary: "Update a master feature" })
  updateFeature(
    @Param("id") id: string,
    @Body() dto: Partial<CreatePlanFeatureDto>,
  ) {
    return this.svc.updateFeature(id, dto);
  }

  @Delete("features/:id")
  @ApiOperation({ summary: "Delete (soft) a master feature" })
  deleteFeature(@Param("id") id: string) {
    return this.svc.deleteFeature(id);
  }
}
