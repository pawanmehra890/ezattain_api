
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { DepartmentsController } from './departments.controller';
import { DepartmentsService } from './departments.service';
import { DepartmentNamesService } from './department-names.service';
import { DepartmentCronService } from './departments-cron.service';
import { Department } from './entities/department.entity';
import { DepartmentName } from './entities/department-name.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Room } from '../rooms/entities/room.entity';
import { WorkOrderCategory } from '../work-orders/entities/work-order-category.entity';
import { ApiSyncLog } from '../../common/entities/api-sync-log.entity';
import { YunattLoggerService } from '../../common/services/yunatt-logger.service';
import { AdminNotificationsModule } from '../admin-notifications/admin-notifications.module';


@Module({
  imports: [
    TypeOrmModule.forFeature([
      Department,
      DepartmentName,
      Shelter,
      Room,
      WorkOrderCategory,
      ApiSyncLog,
    ]),
    HttpModule.register({ timeout: 120000, maxRedirects: 5 }),
    AdminNotificationsModule,
  ],
  controllers: [DepartmentsController],
  providers: [
    DepartmentsService,
    DepartmentNamesService,
    DepartmentCronService,
    YunattLoggerService,
  ],
  exports: [DepartmentsService, DepartmentNamesService],
})
export class DepartmentsModule {}
