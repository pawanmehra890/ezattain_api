import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { Employee, EmployeeSchema } from './entities/employee.entity';
import { AuthUser, AuthUserSchema } from '../auth/entities/auth-user.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { Department, DepartmentSchema } from '../departments/entities/department.entity';
import { AuthModule } from '../auth/auth.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Employee.name, schema: EmployeeSchema },
      { name: AuthUser.name, schema: AuthUserSchema },
      { name: Shelter.name, schema: ShelterSchema },
      { name: Department.name, schema: DepartmentSchema },
    ]),
    AuthModule,
    EmailModule,
  ],
  controllers: [EmployeesController],
  providers: [EmployeesService],
  exports: [EmployeesService],
})
export class EmployeesModule { }

