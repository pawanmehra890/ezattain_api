import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type LeaveRecordDocument = LeaveRecord & Document;

@Schema({ timestamps: true, collection: 'leave_records' })
export class LeaveRecord {
  @Prop({ required: true })
  id: number;

  @Prop({ type: Number, required: false })
  staffId?: number;

  @Prop()
  oddNumbers?: string;

  @Prop({ type: Number, required: false })
  genre?: number;

  @Prop()
  typeId?: string;

  @Prop()
  typeName?: string;

  @Prop({ type: Number, required: false })
  startTime?: number;

  @Prop()
  startTimeStr?: string;

  @Prop({ type: Number, required: false })
  endTime?: number;

  @Prop()
  endTimeStr?: string;

  @Prop({ type: Number, required: false })
  day?: number;

  @Prop({ type: Number, required: false })
  hour?: number;

  @Prop({ type: Number, required: false })
  minute?: number;

  @Prop()
  reason?: string;

  @Prop()
  remark?: string;

  @Prop({ type: Number, required: false })
  passed?: number;

  @Prop({ type: Number, required: false })
  approveId?: number;

  @Prop({ type: Number, required: false })
  approveTime?: number;

  @Prop()
  inLongitude?: string;

  @Prop()
  inLatitude?: string;

  @Prop()
  inAddress?: string;

  @Prop()
  outLongitude?: string;

  @Prop()
  outLatitude?: string;

  @Prop()
  outAddress?: string;

  @Prop({ type: Number, required: false })
  gmtCreate?: number;

  @Prop({ type: Number, required: false })
  gmtModified?: number;

  @Prop({ type: Number, required: false })
  customerId?: number;

  @Prop()
  staffIds?: string;

  @Prop()
  staffName?: string;

  @Prop()
  staffNumber?: string;

  @Prop()
  approveName?: string;

  @Prop()
  approveTimeStr?: string;

  @Prop({ type: Array, required: false })
  processDtos?: any[];

    @Prop({ type: Boolean, required: false })
    rightGenre?: boolean;

    @Prop({ type: Boolean, required: false })
    rightTime?: boolean;

    // Multi-tenant: Connect leave record to shelter via staffId -> user -> shelterId
    @Prop({ type: Types.ObjectId, ref: 'Shelter', required: false })
    shelterId?: Types.ObjectId;
}

export const LeaveRecordSchema = SchemaFactory.createForClass(LeaveRecord);

