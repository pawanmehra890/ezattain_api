import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type RoomDocument = Room & Document;

@Schema({ timestamps: true, collection: 'rooms' })
export class Room {
    @Prop({ required: true, unique: true })
    roomNumber: string;

    @Prop({ required: true })
    floor: number;
}

export const RoomSchema = SchemaFactory.createForClass(Room);

