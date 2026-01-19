import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type WorkOrderCategoryDocument = WorkOrderCategory & Document;

@Schema({ timestamps: true, collection: 'work_order_categories' })
export class WorkOrderCategory {
  @Prop({ required: true })
  name: string; // Category name (e.g., "Plumbing", "Electrical", "HVAC")

  @Prop({ default: true })
  isActive: boolean; // Active/inactive status

  // Relationships
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId; // Always required - each shelter manages their own categories
}

export const WorkOrderCategorySchema = SchemaFactory.createForClass(WorkOrderCategory);
