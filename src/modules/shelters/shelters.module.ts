import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SheltersController } from './shelters.controller';
import { SheltersService } from './shelters.service';
import { Shelter } from './entities/shelter.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { MemberPlansModule } from '../member-plans/member-plans.module';
import { AdminNotificationsModule } from '../admin-notifications/admin-notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Shelter, AuthUser]),
    AuthModule,
    EmailModule,
    MemberPlansModule,
    AdminNotificationsModule,
  ],
  controllers: [SheltersController],
  providers: [SheltersService],
  exports: [SheltersService],
})
export class SheltersModule {}
