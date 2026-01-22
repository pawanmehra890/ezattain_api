import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type OrganisationDocument = Organisation & Document;

@Schema({ timestamps: true, collection: 'organisations' })
export class Organisation {
    @Prop({ required: true })
    name: string;

    @Prop()
    country?: string;

    @Prop()
    state?: string;

    @Prop()
    logo?: string;

    @Prop({ default: true })
    isActive: boolean;

    @Prop({ default: false })
    isDeleted: boolean;
}

export const OrganisationSchema = SchemaFactory.createForClass(Organisation);
