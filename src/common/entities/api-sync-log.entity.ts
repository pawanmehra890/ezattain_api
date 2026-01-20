import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ApiSyncLogDocument = ApiSyncLog & Document;

@Schema({ timestamps: true, collection: 'api_sync_logs' })
export class ApiSyncLog {
    @Prop({ type: Types.ObjectId, ref: 'Shelter', required: false })
    shelterId?: Types.ObjectId;

    @Prop({ required: true, enum: ['ATTENDANCE', 'DEPARTMENTS', 'CLIENTS', 'DEVICES'] })
    module: string;

    @Prop({ required: true })
    url: string;

    @Prop({ required: true })
    startTime: Date;

    @Prop({ required: true })
    endTime: Date;

    @Prop({ required: true })
    durationMs: number;

    @Prop({ required: true, enum: ['SUCCESS', 'FAILURE'] })
    status: string;

    @Prop()
    statusCode?: number;

    @Prop()
    recordsCount?: number;

    @Prop()
    errorMessage?: string;

    @Prop({ type: Object })
    metadata?: Record<string, any>;
}

export const ApiSyncLogSchema = SchemaFactory.createForClass(ApiSyncLog);
