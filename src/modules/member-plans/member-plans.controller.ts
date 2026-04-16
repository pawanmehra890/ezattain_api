import {
  Controller, Get, Post, Patch, Delete,
  Param, Body, UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { MemberPlansService } from './member-plans.service';
import { CreateMemberPlanDto } from './dto/create-member-plan.dto';
import { UpdateMemberPlanDto } from './dto/update-member-plan.dto';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { CreatePlanFeatureDto } from './dto/create-plan-feature.dto';

@ApiTags('Member Plans')
@ApiBearerAuth()
@Controller('member-plans')
@UseGuards(JwtAuthGuard)
export class MemberPlansController {
  constructor(private readonly svc: MemberPlansService) {}

  // Stats
  @Get('stats')
  @ApiOperation({ summary: 'Get MRR / subscriber stats' })
  getStats() { return this.svc.getStats(); }

  // Plans CRUD
  @Post('plans')
  @ApiOperation({ summary: 'Create a new plan' })
  createPlan(@Body() dto: CreateMemberPlanDto) { return this.svc.createPlan(dto); }

  @Get('plans')
  @ApiOperation({ summary: 'List all plans with subscriber counts' })
  findAllPlans() { return this.svc.findAllPlans(); }

  @Get('plans/:id')
  @ApiOperation({ summary: 'Get a single plan' })
  findOnePlan(@Param('id') id: string) { return this.svc.findOnePlan(id); }

  @Patch('plans/:id')
  @ApiOperation({ summary: 'Update a plan' })
  updatePlan(@Param('id') id: string, @Body() dto: UpdateMemberPlanDto) {
    return this.svc.updatePlan(id, dto);
  }

  @Delete('plans/:id')
  @ApiOperation({ summary: 'Delete (soft) a plan' })
  deletePlan(@Param('id') id: string) { return this.svc.deletePlan(id); }

  // Subscriptions CRUD
  @Post('subscriptions')
  @ApiOperation({ summary: 'Subscribe a shelter to a plan' })
  createSub(@Body() dto: CreateSubscriptionDto) { return this.svc.createSubscription(dto); }

  @Get('subscriptions')
  @ApiOperation({ summary: 'List all subscriptions' })
  findAllSubs() { return this.svc.findAllSubscriptions(); }

  @Patch('subscriptions/:id')
  @ApiOperation({ summary: 'Update a subscription' })
  updateSub(@Param('id') id: string, @Body() dto: any) {
    return this.svc.updateSubscription(id, dto);
  }

  @Delete('subscriptions/:id')
  @ApiOperation({ summary: 'Delete (soft) a subscription' })
  deleteSub(@Param('id') id: string) { return this.svc.deleteSubscription(id); }

  // Master Features CRUD
  @Post('features')
  @ApiOperation({ summary: 'Create a master feature' })
  createFeature(@Body() dto: CreatePlanFeatureDto) { return this.svc.createFeature(dto); }

  @Get('features')
  @ApiOperation({ summary: 'List all master features' })
  findAllFeatures() { return this.svc.findAllFeatures(); }

  @Patch('features/:id')
  @ApiOperation({ summary: 'Update a master feature' })
  updateFeature(@Param('id') id: string, @Body() dto: Partial<CreatePlanFeatureDto>) {
    return this.svc.updateFeature(id, dto);
  }

  @Delete('features/:id')
  @ApiOperation({ summary: 'Delete (soft) a master feature' })
  deleteFeature(@Param('id') id: string) { return this.svc.deleteFeature(id); }
}
