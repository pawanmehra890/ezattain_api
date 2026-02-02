import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type LoginOtpLogDocument = LoginOtpLog & Document;

/**
 * Logs OTP-verified logins with the same user/session info returned at login
 * (shelter, admin, employee - same structure as login response user object).
 */
@Schema({ timestamps: true, collection: 'login_otp_logs' })
export class LoginOtpLog {
  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  role: string; // 'admin' | 'shelter' | 'staff'

  @Prop()
  userId?: string;

  @Prop()
  shelterId?: string;

  @Prop()
  employeeId?: string;

  @Prop()
  shelterCode?: string;

  @Prop()
  shelterName?: string;

  @Prop()
  logo?: string;

  @Prop()
  profileLogo?: string;

  @Prop()
  profilePicture?: string;

  @Prop({ default: Date.now })
  verifiedAt: Date;
}

export const LoginOtpLogSchema = SchemaFactory.createForClass(LoginOtpLog);
