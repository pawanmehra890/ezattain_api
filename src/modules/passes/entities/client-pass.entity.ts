import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ClientPassDocument = ClientPass & Document;

/**
 * Pass for a client. Shelter creates a pass with start/end date and start/end time.
 * Use either clientId (MongoDB client _id) or enrollId (attendance/user enrollId) to avoid client lookup issues.
 * createdAt is set automatically when the pass is created.
 */
@Schema({ timestamps: true, collection: 'client_passes' })
export class ClientPass {
  @Prop({ type: Types.ObjectId, ref: 'Client', required: false })
  clientId?: Types.ObjectId;

  /** EnrollId from attendance/users – use this to create pass without client in DB; attendance matched by enrollId. */
  @Prop({ type: Number, required: false })
  enrollId?: number;

  @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
  shelterId: Types.ObjectId;

  /** Date when the pass starts (e.g. 2025-02-02) */
  @Prop({ required: true })
  startDate: Date;

  /** Time when the pass starts, 24h format e.g. "09:00" (9 AM) */
  @Prop({ required: true })
  startTime: string;

  /** Date when the pass ends (e.g. 2025-02-10) */
  @Prop({ required: true })
  endDate: Date;

  /** Time when the pass ends, 24h format e.g. "10:00" (10 AM) */
  @Prop({ required: true })
  endTime: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ClientPassSchema = SchemaFactory.createForClass(ClientPass);
