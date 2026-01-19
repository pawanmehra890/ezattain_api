import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type WorkOrderHistoryDocument = WorkOrderHistory & Document;

@Schema({ timestamps: true, collection: 'work_order_histories' })
export class WorkOrderHistory {
  @Prop({ type: Types.ObjectId, ref: 'WorkOrder', required: true })
  workOrderId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;

  @Prop()
  fromStatus?: string;

  @Prop({ required: true })
  toStatus: string;

  @Prop()
  note?: string;

  // The time the change happened (defaults to createdAt from timestamps,
  // but we keep a separate field to query easily if needed)
  @Prop({ default: () => new Date() })
  changedAt: Date;
}

export const WorkOrderHistorySchema = SchemaFactory.createForClass(WorkOrderHistory);

