import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type AnnouncementDocument = Announcement & Document;

@Schema({ timestamps: true, collection: 'announcements' })
export class Announcement {
    @Prop({ required: true })
    subject: string;

    @Prop({ required: true })
    message: string;

    @Prop({ type: [String], required: true })
    emails: string[];

    @Prop({ type: Types.ObjectId, ref: 'Shelter' })
    shelterId?: Types.ObjectId;

    @Prop({ type: Types.ObjectId, ref: 'StaffUser' })
    createdBy?: Types.ObjectId;

    createdAt?: Date;
    updatedAt?: Date;
}

export const AnnouncementSchema = SchemaFactory.createForClass(Announcement);
