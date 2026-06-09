import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { DepartmentMaster } from "./entities/department-master.entity";
import { DepartmentMasterService } from "./department-master.service";
import { DepartmentMasterController } from "./department-master.controller";

@Module({
  imports: [TypeOrmModule.forFeature([DepartmentMaster])],
  controllers: [DepartmentMasterController],
  providers: [DepartmentMasterService],
  exports: [DepartmentMasterService],
})
export class DepartmentMasterModule {}
