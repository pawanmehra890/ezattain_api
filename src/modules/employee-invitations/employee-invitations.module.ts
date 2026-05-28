import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeInvitationsController } from './employee-invitations.controller';
import { EmployeeInvitationsService } from './employee-invitations.service';
import { EmployeeInvitation } from './entities/employee-invitation.entity';
import { Employee } from '../employees/entities/employee.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { SmsModule } from '../sms/sms.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmployeeInvitation, Employee, AuthUser]),
    SmsModule,
  ],
  controllers: [EmployeeInvitationsController],
  providers: [EmployeeInvitationsService],
  exports: [EmployeeInvitationsService],
})
export class EmployeeInvitationsModule {}
