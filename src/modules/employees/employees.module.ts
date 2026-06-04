import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Department } from '../departments/entities/department.entity';
import { EmployeeFacility } from './entities/employee-facility.entity';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';
import { SmsModule } from '../sms/sms.module';
import { EmployeesVerificationService } from './employees-verification.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuthUser, Shelter, Department, EmployeeFacility]),
    AuthModule,
    EmailModule,
    SmsModule,
  ],
  controllers: [EmployeesController],
  providers: [EmployeesService, EmployeesVerificationService],
  exports: [EmployeesService],
})
export class EmployeesModule { }
