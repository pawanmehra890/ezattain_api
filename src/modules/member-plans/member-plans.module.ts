import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberPlan } from './entities/member-plan.entity';
import { PlanSubscription } from './entities/plan-subscription.entity';
import { PlanFeature } from './entities/plan-feature.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { MemberPlansService } from './member-plans.service';
import { MemberPlansController } from './member-plans.controller';

@Module({
  imports: [TypeOrmModule.forFeature([MemberPlan, PlanSubscription, PlanFeature, AuthUser, Shelter])],
  controllers: [MemberPlansController],
  providers: [MemberPlansService],
  exports: [MemberPlansService],
})
export class MemberPlansModule {}
