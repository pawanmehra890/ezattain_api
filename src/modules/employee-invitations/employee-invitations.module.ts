import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeInvitationsController } from './employee-invitations.controller';
import { EmployeeInvitationsService } from './employee-invitations.service';
import { EmployeeInvitation } from './entities/employee-invitation.entity';
import { Employee } from '../employees/entities/employee.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { EmployeeFacility } from '../employees/entities/employee-facility.entity';
import { Role } from '../roles/entities/role.entity';
import { SmsModule } from '../sms/sms.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([EmployeeInvitation, Employee, AuthUser, EmployeeFacility, Role]),
    SmsModule,
    EmailModule,
  ],
  controllers: [EmployeeInvitationsController],
  providers: [EmployeeInvitationsService],
  exports: [EmployeeInvitationsService],
})
export class EmployeeInvitationsModule {}
