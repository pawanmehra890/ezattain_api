import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { WorkOrdersController } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';
import { WorkOrder, WorkOrderSchema } from './entities/work-order.entity';
import { WorkOrderEmail, WorkOrderEmailSchema } from './entities/work-order-email-template.entity';
import { Shelter, ShelterSchema } from '../shelters/entities/shelter.entity';
import { EmailModule } from '../email/email.module';
import { WorkOrderEmailController } from './work-order-email-template.controller';
import { WorkOrderEmailService } from './work-order-email-template.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WorkOrder.name, schema: WorkOrderSchema },
      { name: WorkOrderEmail.name, schema: WorkOrderEmailSchema },
      { name: Shelter.name, schema: ShelterSchema },
    ]),
    EmailModule,
  ],
  controllers: [WorkOrderEmailController, WorkOrdersController],
  providers: [WorkOrdersService, WorkOrderEmailService],
  exports: [WorkOrdersService, WorkOrderEmailService],
})
export class WorkOrdersModule { }
