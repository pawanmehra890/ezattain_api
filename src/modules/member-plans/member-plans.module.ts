import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { MemberPlan } from "./entities/member-plan.entity";
import { PlanSubscription } from "./entities/plan-subscription.entity";
import { PlanFeature } from "./entities/plan-feature.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Device } from "../devices/entities/device.entity";
import { Client } from "../clients/entities/client.entity";
import { Room } from "../rooms/entities/room.entity";
import { SubscriptionPayment } from "./entities/subscription-payment.entity";
import { MemberPlansService } from "./member-plans.service";
import { PlanLimitsService } from "./plan-limits.service";
import { MemberPlansController } from "./member-plans.controller";
import { CouponsModule } from "../coupons/coupons.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MemberPlan,
      PlanSubscription,
      PlanFeature,
      AuthUser,
      Shelter,
      Device,
      Client,
      Room,
      SubscriptionPayment,
    ]),
    CouponsModule,
  ],
  controllers: [MemberPlansController],
  providers: [MemberPlansService, PlanLimitsService],
  exports: [MemberPlansService, PlanLimitsService],
})
export class MemberPlansModule {}
