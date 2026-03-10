import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AuthUserDocument = AuthUser & Document;

@Schema({ timestamps: true, collection: 'auth_users' })
export class AuthUser {
  @Prop({ required: true, unique: true })
  email: string;

  @Prop({ required: true })
  password: string;

  @Prop({ default: 'user' })
  role: string; // 'admin', 'shelter', or 'staff'

  @Prop({ default: true })
  isActive: boolean;

  // Multi-tenant: Connect auth user to shelter (for shelter and staff roles)
  @Prop({ type: String, required: false })
  shelterId?: string; // Shelter ID for shelter and staff users

  // MFA: when false, user can log in with email+password only (no OTP)
  @Prop({ default: true })
  mfaEnabled: boolean;

  // Admin personal info
  @Prop()
  firstName?: string;

  @Prop()
  lastName?: string;

  @Prop()
  mobileNumber?: string;
}

export const AuthUserSchema = SchemaFactory.createForClass(AuthUser);

