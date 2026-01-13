import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BedAssignmentHistoryDocument = BedAssignmentHistory & Document;

@Schema({ timestamps: true, collection: 'bed_assignment_history' })
export class BedAssignmentHistory {
    @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
    roomId: Types.ObjectId;

    @Prop({ required: true })
    roomNumber: string;

    @Prop({ required: true })
    bedNumber: string;

    @Prop({ required: true })
    enrollId: number; // User's enrollId

    @Prop()
    clientName?: string; // Client name (optional)

    @Prop({ required: true })
    action: string; // 'assigned' or 'unassigned'

    @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
    shelterId: Types.ObjectId;

    @Prop()
    assignedBy?: string; // User who performed the action (optional)

    @Prop()
    notes?: string; // Additional notes (optional)
}

export const BedAssignmentHistorySchema = SchemaFactory.createForClass(BedAssignmentHistory);

// Create indexes for better query performance
BedAssignmentHistorySchema.index({ roomId: 1, bedNumber: 1 });
BedAssignmentHistorySchema.index({ enrollId: 1 });
BedAssignmentHistorySchema.index({ shelterId: 1 });
BedAssignmentHistorySchema.index({ createdAt: -1 });
