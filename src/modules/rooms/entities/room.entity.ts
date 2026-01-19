import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RoomDocument = Room & Document;

// Bed subdocument schema
@Schema({ _id: false })
export class Bed {
    @Prop({ required: true })
    bedNumber: string;

    @Prop({ default: 'vacant', enum: ['vacant', 'occupied', 'out of order'] })
    status: string; // 'vacant', 'occupied', or 'out of order'

    @Prop({ required: false })
    assignedUserId?: number; // enrollId of the assigned user/client

    @Prop({ required: false })
    assignedClientName?: string; // Client name (optional)
}

export const BedSchema = SchemaFactory.createForClass(Bed);

@Schema({ timestamps: true, collection: 'rooms' })
export class Room {
    @Prop({ required: true })
    roomNumber: string; // Unique per shelter (not globally unique)

    @Prop({ required: true })
    floor: number;

    @Prop({ type: [BedSchema], default: [] })
    beds: Bed[];

    // Multi-tenant: Connect room to shelter
    @Prop({ type: Types.ObjectId, ref: 'Shelter', required: true })
    shelterId: Types.ObjectId;

    // Soft delete: Track when room was deleted
    @Prop({ required: false })
    deletedAt?: Date;
}

export const RoomSchema = SchemaFactory.createForClass(Room);

// Create compound index for roomNumber + shelterId uniqueness (after schema creation)
RoomSchema.index({ roomNumber: 1, shelterId: 1 }, { unique: true });
