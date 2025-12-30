import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DeviceDocument = Device & Document;

@Schema({ timestamps: true, collection: 'devices' })
export class Device {
  @Prop({ required: true, unique: true })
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
}

export const DeviceSchema = SchemaFactory.createForClass(Device);

