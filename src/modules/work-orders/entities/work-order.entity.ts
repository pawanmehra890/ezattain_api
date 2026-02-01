import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type WorkOrderDocument = WorkOrder & Document;

@Schema({ timestamps: true, collection: 'work_orders' })
export class WorkOrder {
  @Prop({ unique: true, sparse: true })
  workOrderNumber?: string; // Human-readable ID e.g. WO102-000001

  @Prop()
  email?: string; // Optional; notifications use emails array from request

  @Prop()
  firstName: string;

  @Prop()
  lastName: string;

  @Prop({ required: true })
  title: string;

  @Prop()
  floor?: number;

  @Prop()
  roomNo?: string;

  @Prop()
  bedNo?: string;

  @Prop({ required: true })
  priorityLevel: string; // e.g., 'low', 'medium', 'high', 'urgent'

  @Prop({ type: Types.ObjectId, ref: 'WorkOrderCategory' })
  categoryId?: Types.ObjectId;

  @Prop({ required: true })
  requestDate: Date;

  @Prop()
  description?: string;

  @Prop()
  workCompletedBy?: string;

  @Prop()
  completedDate?: Date;

  @Prop({ default: false })
  completedWorkInspected: boolean;

  @Prop()
  completedWorkInspectedDate?: Date;

  // Relationships
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;

  @Prop({ default: 'pending' })
  status: string; // 'pending', 'in_progress', 'completed', 'cancelled'

  // Track who created this work order (for employees to see only their own)
  @Prop({ type: Types.ObjectId, ref: 'Employee', required: false })
  createdBy?: Types.ObjectId; // Employee ID who created this work order
}

export const WorkOrderSchema = SchemaFactory.createForClass(WorkOrder);
