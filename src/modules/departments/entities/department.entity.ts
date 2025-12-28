import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DepartmentDocument = Department & Document;

@Schema({ timestamps: true, collection: 'departments' })
export class Department {
  @Prop({ required: true })
  id: number;

  @Prop({ required: true })
  name: string;

  @Prop()
  code?: string;

  @Prop()
  phone?: string;

  @Prop()
  createDate?: string;

  @Prop()
  createDateStr?: string;

  @Prop()
  remark?: string;

  @Prop({ type: Number })
  parentId?: number;

  @Prop()
  customerId?: number;
}

export const DepartmentSchema = SchemaFactory.createForClass(Department);

