import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CheckInCheckOutDocument = CheckInCheckOut & Document;

@Schema({ timestamps: true, collection: 'check_in_check_out' })
export class CheckInCheckOut {
  @Prop({ required: true })
  roomNumber: string;

  @Prop({ required: true })
  roomId: string;

  @Prop({ required: true })
  bedNumber: string;

  @Prop({ required: true })
  enrollId: number;

  @Prop()
  staffNumber?: string;

  @Prop({ required: true })
  userName: string;

  @Prop()
  departmentId?: number;

  @Prop()
  email?: string;

  @Prop()
  phone?: string;

  @Prop({ required: true, enum: ['check-in', 'check-out'] })
  action: string; // 'check-in' or 'check-out'

  @Prop({ required: true })
  attendanceTime: Date; // Time when check-in/check-out happened

  // Multi-tenant: Connect check-in/check-out to shelter
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;
}

export const CheckInCheckOutSchema = SchemaFactory.createForClass(CheckInCheckOut);

