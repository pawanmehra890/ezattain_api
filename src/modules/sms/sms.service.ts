import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Zavudev from '@zavudev/sdk';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private readonly zavu: Zavudev | null;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ZAVU_API_KEY');
    this.zavu = apiKey ? new Zavudev({ apiKey }) : null;
    if (!this.zavu) {
      this.logger.warn('ZAVU_API_KEY not set — SMS will log to console only');
    }
  }

  private toE164(phone: string): string {
    const trimmed = phone.trim();
    if (trimmed.startsWith('+')) return trimmed;
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return trimmed;
    return `+${digits}`;
  }

  /** US numbers use country code 1 in E.164 (+1XXXXXXXXXX). */
  private isUSPhone(e164: string): boolean {
    return /^\+1\d{10}$/.test(e164);
  }

  /** Indian numbers use country code 91 in E.164 (+91XXXXXXXXXX). */
  private isIndianPhone(e164: string): boolean {
    return /^\+91\d{10}$/.test(e164);
  }

  private buildLoginOtpMessage(otp: string): string {
    const otptemplate =  `${otp} is your verification code to sign in to EzAttain. \nThis code will expire in 5 minutes. \nFor your security, do not share this code with anyone.`;
    console.log('otptemplate>>>>>>>>>>', otptemplate)
    return otptemplate;
  }

  async sendLoginOtp(to: string, otp: string): Promise<{ success: boolean; error?: string }> {
    const text = this.buildLoginOtpMessage(otp);
    const sender = this.configService.get<string>('ZAVU_SENDER') || 'kd75n4bn3yntmjxwftgvxwz5nh873shv';
    const recipient = this.toE164(to);

    // TEMP: only send SMS for non-Indian numbers. Set ZAVU_SKIP_SMS_FOR_INDIAN=false to enable +91 SMS.
    const skipIndian =
      this.configService.get<string>('ZAVU_SKIP_SMS_FOR_INDIAN') !== 'false';
    if (skipIndian && this.isIndianPhone(recipient)) {
      this.logger.log(`📱 SMS skipped for Indian number ${recipient} (temp). OTP: ${otp}`);
      return { success: true };
    }

    if (!this.zavu) {
      this.logger.log(`📱 DEMO SMS to ${recipient}: ${otp}`);
      return { success: true };
    }

    try {
      const channel = this.isUSPhone(recipient) ? 'sms' : 'sms_oneway';
      await this.zavu.messages.send(
        {
          to: recipient,
          channel,
          text,
        },
        {
          headers: { 'Zavu-Sender': sender },
        },
      );
      this.logger.log(`Login OTP SMS sent to ${recipient} via ${channel}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`❌ SMS send failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}
