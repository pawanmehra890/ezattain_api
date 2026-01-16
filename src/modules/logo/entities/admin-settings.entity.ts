import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AdminSettingsDocument = AdminSettings & Document;

@Schema({ timestamps: true, collection: 'admin_settings' })
export class AdminSettings {
  @Prop({ required: true, unique: true, default: 'default' })
  key: string; // Always 'default' - single document for all admin settings

  @Prop()
  logo?: string; // Admin logo URL stored in Cloudinary

  @Prop()
  updatedBy?: string; // User ID who last updated the settings
}

export const AdminSettingsSchema = SchemaFactory.createForClass(AdminSettings);
