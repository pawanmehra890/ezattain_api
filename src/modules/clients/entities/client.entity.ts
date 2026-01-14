import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ClientDocument = Client & Document;

@Schema({ timestamps: true, collection: 'clients' })
export class Client {
  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  @Prop()
  address?: string;

  @Prop({ type: Number })
  sex?: number; // 0 for male, 1 for female
  @Prop()
  gender?: string; // "Male", "Female", "Other", etc.

  @Prop()
  idNumber?: string;

  @Prop()
  dateOfBirth?: Date;

  @Prop()
  emergencyContact?: string;

  @Prop()
  emergencyPhone?: string;

  @Prop()
  notes?: string;
  @Prop()
  caresId?: string;

  // Relationships
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Employee', required: false })
  createdByEmployeeId?: Types.ObjectId; // Employee who created this client

  @Prop({ default: 'active' })
  status: string; // 'active' or 'inactive'

  @Prop({ default: true })
  isActive: boolean;
}

export const ClientSchema = SchemaFactory.createForClass(Client);

// Create compound unique indexes on email + shelterId and phone + shelterId
// This ensures email and phone are unique per shelter (not globally)
// Same email/phone can exist in different shelters
ClientSchema.index({ email: 1, shelterId: 1 }, { unique: true });
ClientSchema.index({ phone: 1, shelterId: 1 }, { unique: true });