import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type EmployeeDocument = Employee & Document;

@Schema({ timestamps: true, collection: 'employees' })
export class Employee {
  @Prop({ required: true })
  fullName: string;

  @Prop({ required: true, unique: true })
  email: string;

  @Prop({ required: true })
  phone: string;

  @Prop()
  department?: string;

  // Base64 profile picture (stored as string)
  @Prop()
  profilePicture?: string;

  @Prop({ type: Number })
  sex?: number; // 0 for male, 1 for female (same format as live server)

  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;

  @Prop({ default: 'active' })
  status: string; // 'active' or 'inactive'

  @Prop()
  password?: string; // Hashed password

  @Prop({ default: 'staff' })
  role: string; // 'staff'

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: false })
  isDeleted: boolean; // For soft delete

  // Name split fields
  @Prop()
  firstName?: string;

  @Prop()
  lastName?: string;

  // Separate mobile number (personal), distinct from work phone
  @Prop()
  mobileNumber?: string;
}

export const EmployeeSchema = SchemaFactory.createForClass(Employee);

// Create compound unique index on phone + shelterId (phone should be unique per shelter, not globally)
// This allows the same phone number in different shelters
EmployeeSchema.index({ phone: 1, shelterId: 1 }, { unique: true });