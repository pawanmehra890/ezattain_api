import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type StaffUserDocument = StaffUser & Document;

@Schema({ timestamps: true, collection: 'staff_users' })
export class StaffUser {
  @Prop({ required: true })
  id: number;

  @Prop()
  enrollId?: string;

  @Prop()
  staffNumber?: string;

  @Prop({ required: true })
  name: string;

  @Prop()
  idNumber?: string;

  @Prop()
  icCard?: string;

  @Prop()
  mobile?: string;

  @Prop()
  punchPwd?: string;

  @Prop({ type: Number, required: false })
  departmentId?: number;

  @Prop()
  staffTypeId?: string;

  @Prop()
  staffType?: string;

  @Prop()
  staffDate?: string;

  @Prop()
  staffDateStr?: string;

  @Prop({ type: Number, required: false })
  staffStatus?: number;

  @Prop()
  sex?: string;

  @Prop()
  stationId?: string;

  @Prop()
  station?: string;

  @Prop()
  address?: string;

  @Prop()
  degreeId?: string;

  @Prop()
  degree?: string;

  @Prop()
  email?: string;

  @Prop()
  phone?: string;

  @Prop({ type: Boolean, required: false })
  appLogin?: boolean;

  @Prop({ type: Boolean, required: false })
  punch?: boolean;

  @Prop({ type: Boolean, required: false })
  senior?: boolean;

  @Prop({ type: Boolean, required: false })
  admin?: boolean;

  @Prop({ type: Boolean, required: false })
  superAdmin?: boolean;

  @Prop()
  adminRemark?: string;

  @Prop({ type: Boolean, required: false })
  leave?: boolean;

  @Prop()
  leaveType?: string;

  @Prop()
  leaveDate?: string;

  @Prop()
  leaveDateStr?: string;

  @Prop()
  leaveReason?: string;

  @Prop()
  photo?: string;

  @Prop({ type: Number, required: false })
  customerId?: number;

  @Prop()
  remark?: string;

  // Multi-tenant: Connect user/client to shelter (for synced users from external API)
  @Prop({ type: String, required: false })
  shelterId?: string; // Can be ObjectId or string depending on sync source

  // Track which employee created this user (for manual additions)
  @Prop({ type: String, required: false })
  createdByEmployeeId?: string; // Employee ID who created this user
}

export const StaffUserSchema = SchemaFactory.createForClass(StaffUser);

// Create compound unique indexes on email + shelterId and phone + shelterId
// This ensures email and phone are unique per shelter (not globally)
// Same email/phone can exist in different shelters
StaffUserSchema.index({ email: 1, shelterId: 1 }, { unique: true, sparse: true });
StaffUserSchema.index({ phone: 1, shelterId: 1 }, { unique: true, sparse: true });

// Create unique index on icCard (caresId) - must be globally unique
// Sparse index allows multiple null/undefined values
StaffUserSchema.index({ icCard: 1 }, { unique: true, sparse: true });
