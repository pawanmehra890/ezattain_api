import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ClientDocument = Client & Document;

@Schema({ timestamps: true, collection: 'clients' })
export class Client {
  @Prop({ required: true })
  fullName: string;

  @Prop()
  email?: string;

  @Prop()
  phone?: string;

  @Prop()
  address?: string;

  @Prop({ type: Number })
  sex?: number; // 0 for male, 1 for female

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

