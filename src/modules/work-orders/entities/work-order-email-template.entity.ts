import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type WorkOrderEmailDocument = WorkOrderEmail & Document;

@Schema({ timestamps: true, collection: 'work_order_emails' })
export class WorkOrderEmail {
  @Prop({ required: true })
  email: string; // Email address

  @Prop({ default: false })
  isActive: boolean; // Active/inactive status

  @Prop()
  name?: string; // Optional name/description for the email

  // Relationships
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId; // Always required - each shelter manages their own emails

  @Prop({ type: Types.ObjectId, ref: 'WorkOrderCategory' })
  categoryId?: Types.ObjectId; // Optional - filter emails by category
}

export const WorkOrderEmailSchema = SchemaFactory.createForClass(WorkOrderEmail);
