import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type DeviceDocument = Device & Document;

@Schema({ timestamps: true, collection: 'devices' })
export class Device {
  @Prop({ required: true })
  series: string;

  @Prop({ required: true })
  type: number;

  @Prop({ required: true })
  name: string;

  @Prop({ type: [Number], required: true })
  departmentIds: number[];

  @Prop({ type: [Number], required: false })
  staffIds?: number[];

  @Prop({ type: [Number], required: false })
  spstaffIds?: number[];

  @Prop()
  modelname?: string;

  @Prop()
  ip?: string;

  @Prop()
  remark?: string;

  @Prop({ type: Number, required: false })
  customerId?: number;

  @Prop()
  location?: string;

  @Prop()
  machineType?: string; // Type/category of machine (e.g., "entry", "exit", "main")

  @Prop()
  machineFor?: string; // What the machine is used for (e.g., "client", "staff", "visitor")

  // Multi-tenant: Connect device to shelter
  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;
}

export const DeviceSchema = SchemaFactory.createForClass(Device);

// Compound unique index: series must be unique per shelter
DeviceSchema.index({ series: 1, shelterId: 1 }, { unique: true });

