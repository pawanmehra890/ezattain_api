import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ShelterDocument = Shelter & Document;

@Schema({ timestamps: true, collection: 'shelters' })
export class Shelter {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true })
  code: string;

  @Prop()
  address?: string;

  @Prop()
  city?: string;

  @Prop()
  phone?: string;

  @Prop()
  state?: string;

  @Prop()
  token?: string;

  @Prop()
  customerId?: string;

  @Prop({ unique: true, sparse: true })
  email?: string;

  @Prop()
  password?: string; // Hashed password

  @Prop({ default: 'shelter' })
  role: string; // 'admin', 'shelter', or 'staff'

  @Prop({ default: true })
  isActive: boolean;

  // Soft delete flag - when true, shelter is considered deleted and should not appear in lists
  @Prop({ default: false })
  isDeleted: boolean;

  // Logo URL (stored in Cloudinary)
  @Prop()
  logo?: string;

  // Profile Logo (base64 encoded image)
  @Prop()
  profileLogo?: string;

  // Custom email sender settings (if set, emails from this shelter will use these)
  @Prop()
  fromEmail?: string; // Custom "from" email address

  @Prop()
  fromName?: string; // Custom "from" name

  @Prop({ unique: true, sparse: true })
  dhsid?: string;

  @Prop()
  zipCode?: string;

  @Prop()
  billingEmail?: string;

  @Prop({ type: 'ObjectId', ref: 'Organisation' })
  organisationId?: string;

  // Contact person name fields
  @Prop()
  firstName?: string;

  @Prop()
  lastName?: string;

  // Separate mobile number for contact person
  @Prop()
  mobileNumber?: string;
}

export const ShelterSchema = SchemaFactory.createForClass(Shelter);
// NOTE: email and dhsid indexes are already defined via @Prop({ unique: true, sparse: true }).
// Do NOT add ShelterSchema.index() calls for them here — that causes duplicate index warnings.