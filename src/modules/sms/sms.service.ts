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
    if (trimmed.startsWith('+')) {
      const digits = trimmed.replace(/\D/g, '');
      return digits ? `+${digits}` : trimmed;
    }
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return trimmed;
    if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    }
    if (digits.length === 10) {
      return `+1${digits}`;
    }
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
    return [
      `Your EzAttain Verification Code is: ${otp}`,
      '',
      'This code will expire in 2 minutes for your security purposes.',
      'Please do not share this code with anyone.',
    ].join('\n');
  }

  async sendLoginOtp(to: string, otp: string): Promise<{ success: boolean; error?: string }> {
    const text = this.buildLoginOtpMessage(otp);
    return this.sendSms(to, text, { skipIndian: true, logPrefix: 'Login OTP SMS' });
  }

  async sendAnnouncement(to: string, text: string): Promise<{ success: boolean; error?: string }> {
    return this.sendSms(to, text, { skipIndian: false, logPrefix: 'Announcement SMS', channel: 'sms' });
  }

  /**
   * Send a one-time code over WhatsApp using the configured OTP template.
   * The OTP is passed as template variable {{1}}.
   */
  async sendWhatsappOtp(to: string, otp: string): Promise<{ success: boolean; error?: string }> {
    const sender = this.configService.get<string>('ZAVU_SENDER') || 'kd75n4bn3yntmjxwftgvxwz5nh873shv';
    const templateId =
      this.configService.get<string>('ZAVU_WHATSAPP_OTP_TEMPLATE_ID') || 'ks7570m15pt9r4pampe41cz0w987mprc';
    const recipient = this.toE164(to);

    if (!this.zavu) {
      this.logger.log(`📱 DEMO WhatsApp OTP to ${recipient}: ${otp}`);
      return { success: true };
    }

    try {
      await this.zavu.messages.send(
        {
          to: recipient,
          channel: 'whatsapp',
          messageType: 'template',
          // Authentication templates carry the OTP in both the body variable {{1}}
          // and the copy-code (URL) button parameter at index 0.
          content: {
            templateId,
            templateVariables: { '1': otp },
            templateButtonVariables: { '0': otp },
          } as any,
        },
        {
          headers: { 'Zavu-Sender': sender },
        },
      );
      this.logger.log(`WhatsApp OTP sent to ${recipient}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`❌ WhatsApp send failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  private async sendSms(
    to: string,
    text: string,
    options: { skipIndian: boolean; logPrefix: string; channel?: 'sms' | 'sms_oneway' },
  ): Promise<{ success: boolean; error?: string }> {
    const sender = this.configService.get<string>('ZAVU_SENDER') || 'kd75n4bn3yntmjxwftgvxwz5nh873shv';
    const recipient = this.toE164(to);

    if (options.skipIndian) {
      const skipIndian =
        this.configService.get<string>('ZAVU_SKIP_SMS_FOR_INDIAN') !== 'false';
      if (skipIndian && this.isIndianPhone(recipient)) {
        this.logger.log(`📱 SMS skipped for Indian number ${recipient} (temp).`);
        return { success: true };
      }
    }

    if (!this.zavu) {
      this.logger.log(`📱 DEMO ${options.logPrefix} to ${recipient}: ${text}`);
      return { success: true };
    }

    try {
      const channel = options.channel ?? (this.isUSPhone(recipient) ? 'sms' : 'sms_oneway');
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
      this.logger.log(`${options.logPrefix} sent to-- ${recipient} via ${channel}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`❌ SMS send failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}
