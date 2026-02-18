import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WorkOrdersController } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';
import { WorkOrder, WorkOrderSchema } from './entities/work-order.entity';
import { WorkOrderEmail, WorkOrderEmailSchema } from './entities/work-order-email-template.entity';
import { WorkOrderCategory, WorkOrderCategorySchema } from './entities/work-order-category.entity';
import { WorkOrderHistory, WorkOrderHistorySchema } from './entities/work-order-history.entity';
import { Facility, FacilitySchema } from '../facilities/entities/facility.entity';
import { EmailModule } from '../email/email.module';
import { WorkOrderEmailController } from './work-order-email-template.controller';
import { WorkOrderEmailService } from './work-order-email-template.service';
import { WorkOrderCategoryController } from './work-order-category.controller';
import { WorkOrderCategoryService } from './work-order-category.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WorkOrder.name, schema: WorkOrderSchema },
      { name: WorkOrderEmail.name, schema: WorkOrderEmailSchema },
      { name: WorkOrderCategory.name, schema: WorkOrderCategorySchema },
      { name: WorkOrderHistory.name, schema: WorkOrderHistorySchema },
      { name: Facility.name, schema: FacilitySchema },
    ]),
    EmailModule,
  ],
  controllers: [WorkOrderEmailController, WorkOrderCategoryController, WorkOrdersController],
  providers: [WorkOrdersService, WorkOrderEmailService, WorkOrderCategoryService],
  exports: [WorkOrdersService, WorkOrderEmailService, WorkOrderCategoryService],
})
export class WorkOrdersModule { }
