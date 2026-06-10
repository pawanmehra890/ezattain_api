import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { WorkOrdersController } from "./work-orders.controller";
import { WorkOrdersService } from "./work-orders.service";
import { WorkOrder } from "./entities/work-order.entity";
import { WorkOrderEmail } from "./entities/work-order-email-template.entity";
import { WorkOrderCategory } from "./entities/work-order-category.entity";
import { WorkOrderHistory } from "./entities/work-order-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmailModule } from "../email/email.module";
import { WorkOrderEmailController } from "./work-order-email-template.controller";
import { WorkOrderEmailService } from "./work-order-email-template.service";
import { WorkOrderCategoryController } from "./work-order-category.controller";
import { WorkOrderCategoryService } from "./work-order-category.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WorkOrder,
      WorkOrderEmail,
      WorkOrderCategory,
      WorkOrderHistory,
      Shelter,
      Employee,
    ]),
    EmailModule,
  ],
  controllers: [
    WorkOrderEmailController,
    WorkOrderCategoryController,
    WorkOrdersController,
  ],
  providers: [
    WorkOrdersService,
    WorkOrderEmailService,
    WorkOrderCategoryService,
  ],
  exports: [WorkOrdersService, WorkOrderEmailService, WorkOrderCategoryService],
})
export class WorkOrdersModule {}
