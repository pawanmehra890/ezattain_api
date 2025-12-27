import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ClientDocument = Client & Document;

@Schema({ timestamps: true, collection: 'clients' })
export class Client {
    @Prop({ required: true })
    firstName: string;

    @Prop({ required: true })
    lastName: string;

    @Prop({ required: true, unique: true, index: true })
    phone: string;

    @Prop()
    email?: string;

    @Prop()
    caresId?: string;

    @Prop()
    language?: string;

    @Prop()
    country?: string;

    @Prop()
    bedNumber?: string;

    @Prop()
    assignMachine?: string;

    @Prop({ default: 'Checked In' })
    status: string;
}

export const ClientSchema = SchemaFactory.createForClass(Client);

