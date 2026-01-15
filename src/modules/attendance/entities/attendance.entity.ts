import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AttendanceDocument = Attendance & Document;

@Schema({ timestamps: true, collection: 'attendance' })
export class Attendance {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  staffId: number;

  @Prop({ required: true })
  staffNumber: string;

  @Prop({ required: true })
  enrollId: number;

  @Prop({ required: true })
  staffName: string;

  @Prop({ default: 0 })
  type: number;

  @Prop()
  supplementId?: string;

  @Prop()
  arriveTime?: number;

  @Prop()
  arriveTimeStr?: string;

  @Prop()
  series?: string;

  @Prop({ default: 1 })
  mode: number;

  @Prop({ default: 0 })
  inout: number;

  @Prop({ default: 0 })
  event: number;

  @Prop()
  checkpointId?: string;

  @Prop()
  longitude?: string;

  @Prop()
  latitude?: string;

  @Prop()
  address?: string;

  @Prop()
  remark?: string;

  @Prop()
  customerId?: number;

  @Prop()
  logimage?: string;

  @Prop({ default: 0 })
  temperature: number;

  @Prop()
  temperatureFah?: string;

  @Prop()
  deptId?: number;

  @Prop()
  deptName?: string;

  // Multi-tenant: Connect attendance to shelter via device series
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: false })
  shelterId?: Types.ObjectId;

  // Source of attendance: 'manual' (from check-in API) or 'automatic' (from machine)
  @Prop({ enum: ['manual', 'automatic'], default: 'automatic' })
  source?: string;

  // For manual attendance: room and bed information
  @Prop()
  roomNumber?: string;

  @Prop()
  bedNumber?: string;

  // Creator information for manual attendance records
  @Prop()
  createdByType?: string; // 'employee' or 'shelter'

  @Prop()
  createdById?: string; // Employee ID or Shelter ID

  @Prop()
  createdByName?: string; // Employee name or Shelter name
}

export const AttendanceSchema = SchemaFactory.createForClass(Attendance);

