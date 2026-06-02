import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmployeeFacility } from '../modules/employees/entities/employee-facility.entity';
import { StaffFacilityScopeService } from './services/staff-facility-scope.service';

@Module({
  imports: [TypeOrmModule.forFeature([EmployeeFacility])],
  providers: [StaffFacilityScopeService],
  exports: [StaffFacilityScopeService],
})
export class StaffFacilityScopeModule {}
