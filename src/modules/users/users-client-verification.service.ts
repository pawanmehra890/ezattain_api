import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "crypto";
import { SmsService } from "../sms/sms.service";
import { EmailService } from "../email/email.service";
import { StaffUser } from "./entities/user.entity";

interface ClientPhoneOtpEntry {
  otp: string;
  expiresAt: number;
  verified: boolean;
  countryCode: string;
  phone: string;
}

@Injectable()
export class UsersClientVerificationService {
  private readonly logger = new Logger(UsersClientVerificationService.name);
  private readonly SHORT_OTP_EXPIRY_MS = 2 * 60 * 1000;
  private readonly VERIFIED_WINDOW_MS = 10 * 60 * 1000;
  private readonly EMAIL_TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;
  private readonly clientPhoneOtpStore = new Map<string, ClientPhoneOtpEntry>();
  private readonly clientWhatsappOtpStore = new Map<
    string,
    ClientPhoneOtpEntry
  >();

  constructor(
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    @InjectRepository(StaffUser)
    private readonly userRepo: Repository<StaffUser>,
  ) {}

  private normalizeCountryCode(countryCode?: string): string {
    const raw = (countryCode || "+1").trim();
    if (!raw) return "+1";
    return raw.startsWith("+") ? raw : `+${raw.replace(/\D/g, "")}`;
  }

  private normalizeLocalPhone(phone?: string, countryCode?: string): string {
    let digits = (phone || "").replace(/\D/g, "");
    const codeDigits = this.normalizeCountryCode(countryCode).replace(
      /\D/g,
      "",
    );
    if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
      digits = digits.slice(codeDigits.length);
    }
    return digits;
  }

  normalizePhoneFields(
    phone?: string,
    countryCode?: string,
  ): { phone: string; countryCode: string } {
    const normalizedCountryCode = this.normalizeCountryCode(countryCode);
    const normalizedPhone = this.normalizeLocalPhone(
      phone,
      normalizedCountryCode,
    );
    return { phone: normalizedPhone, countryCode: normalizedCountryCode };
  }

  private formatFullPhone(phone: string, countryCode: string): string {
    return `${countryCode}${phone}`;
  }

  private phoneKey(countryCode: string, phone: string): string {
    return `${countryCode}:${phone}`;
  }

  private generateOtp(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  async sendClientPhoneOtp(phone: string, countryCode?: string) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const otp = this.generateOtp();
    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    this.clientPhoneOtpStore.set(key, {
      otp,
      expiresAt: Date.now() + this.SHORT_OTP_EXPIRY_MS,
      verified: false,
      countryCode: normalized.countryCode,
      phone: normalized.phone,
    });

    const smsTo = this.formatFullPhone(
      normalized.phone,
      normalized.countryCode,
    );
    const smsResult = await this.smsService.sendLoginOtp(smsTo, otp);
    if (!smsResult.success) {
      this.clientPhoneOtpStore.delete(key);
      throw new BadRequestException(
        smsResult.error || "Failed to send OTP SMS",
      );
    }

    this.logger.log(`Client phone OTP sent to ${smsTo}: ${otp}`);
    return {
      message: "OTP has been sent to the phone number.",
      phone: normalized.phone,
      countryCode: normalized.countryCode,
      expiresIn: "2 minutes",
    };
  }

  assertPhoneVerifiedForSave(
    phone: string,
    countryCode: string | undefined,
    phoneOtp: string | undefined,
  ) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    const entry = this.clientPhoneOtpStore.get(key);

    if (phoneOtp) {
      if (!entry || entry.otp !== phoneOtp.trim()) {
        throw new BadRequestException("Invalid OTP");
      }
      if (entry.expiresAt < Date.now() && !entry.verified) {
        throw new BadRequestException(
          "OTP has expired. Please request a new code.",
        );
      }
      entry.verified = true;
      entry.expiresAt = Date.now() + this.VERIFIED_WINDOW_MS;
      this.clientPhoneOtpStore.set(key, entry);
      return normalized;
    }

    if (!entry?.verified || entry.expiresAt < Date.now()) {
      throw new BadRequestException(
        "Phone number must be verified with OTP before saving",
      );
    }

    return normalized;
  }

  consumePhoneVerification(phone: string, countryCode: string | undefined) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    this.clientPhoneOtpStore.delete(key);
  }

  /**
   * Verify a client phone OTP (SMS) from the Verify Client wizard. On success, the
   * verified phone number and country code are saved to the client record and the
   * phone is marked verified.
   */
  async verifyClientPhoneOtp(
    enrollId: string | number | undefined,
    phone: string,
    countryCode: string | undefined,
    otp: string,
  ) {
    if (!otp?.trim()) {
      throw new BadRequestException("OTP is required");
    }
    const normalized = this.assertPhoneVerifiedForSave(phone, countryCode, otp);

    if (
      enrollId !== undefined &&
      enrollId !== null &&
      String(enrollId).trim()
    ) {
      const user = await this.findClientByEnrollId(enrollId);
      user.phone = normalized.phone;
      user.countryCode = normalized.countryCode;
      user.isPhoneVerified = true;
      await this.userRepo.save(user);
    }

    return { message: "Phone number verified successfully" };
  }

  async sendClientWhatsappOtp(phone: string, countryCode?: string) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const otp = this.generateOtp();
    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    this.clientWhatsappOtpStore.set(key, {
      otp,
      expiresAt: Date.now() + this.SHORT_OTP_EXPIRY_MS,
      verified: false,
      countryCode: normalized.countryCode,
      phone: normalized.phone,
    });

    const to = this.formatFullPhone(normalized.phone, normalized.countryCode);
    const result = await this.smsService.sendWhatsappOtp(to, otp);
    if (!result.success) {
      this.clientWhatsappOtpStore.delete(key);
      throw new BadRequestException(
        result.error || "Failed to send WhatsApp OTP",
      );
    }

    this.logger.log(`Client WhatsApp OTP sent to ${to}: ${otp}`);
    return {
      message: "OTP has been sent via WhatsApp.",
      phone: normalized.phone,
      countryCode: normalized.countryCode,
      expiresIn: "2 minutes",
    };
  }

  async verifyClientWhatsappOtp(
    enrollId: string | number | undefined,
    phone: string,
    countryCode: string | undefined,
    otp: string,
  ) {
    if (!otp?.trim()) {
      throw new BadRequestException("OTP is required");
    }
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    const entry = this.clientWhatsappOtpStore.get(key);
    if (!entry || entry.otp !== otp.trim()) {
      throw new BadRequestException("Invalid OTP");
    }
    if (entry.expiresAt < Date.now()) {
      this.clientWhatsappOtpStore.delete(key);
      throw new BadRequestException(
        "OTP has expired. Please request a new code.",
      );
    }

    this.clientWhatsappOtpStore.delete(key);

    if (
      enrollId !== undefined &&
      enrollId !== null &&
      String(enrollId).trim()
    ) {
      const user = await this.findClientByEnrollId(enrollId);
      user.whatsappNumber = normalized.phone;
      user.whatsappCountryCode = normalized.countryCode;
      user.isWhatsappVerified = true;
      await this.userRepo.save(user);
    }

    return { message: "WhatsApp number verified successfully" };
  }

  private async findClientByEnrollId(
    enrollId: string | number,
  ): Promise<StaffUser> {
    const enrollIdStr = String(enrollId);
    const user = await this.userRepo
      .createQueryBuilder("u")
      .where('u."enrollId" = :enrollId', { enrollId: enrollIdStr })
      .getOne();
    if (!user) {
      throw new NotFoundException(
        `Client with enrollId ${enrollIdStr} not found`,
      );
    }
    return user;
  }

  /**
   * Send the client email verification link for the client identified by enrollId.
   * Updates the stored email when a new one is provided.
   */
  async sendClientEmailVerificationByEnrollId(
    enrollId: string | number,
    email?: string,
  ) {
    const user = await this.findClientByEnrollId(enrollId);

    const trimmedEmail = (email || "").trim();
    if (trimmedEmail) {
      user.email = trimmedEmail;
    }
    if (!(user.email || "").trim()) {
      throw new BadRequestException("Email is required");
    }

    await this.sendClientEmailVerification(user);
    return {
      message:
        "Verification email sent. The client must click the link in the email to verify.",
      email: user.email,
    };
  }

  async sendClientEmailVerification(user: StaffUser) {
    const email = (user.email || "").trim();
    if (!email) return;

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + this.EMAIL_TOKEN_EXPIRY_MS);
    user.isEmailVerified = false;
    user.emailVerificationToken = token;
    user.emailVerificationExpiresAt = expiresAt;
    await this.userRepo.save(user);

    const frontendUrl = (
      this.configService.get<string>("FRONTEND_URL") || "http://localhost:3000"
    ).replace(/\/$/, "");
    const verificationUrl = `${frontendUrl}/verify-client-email?token=${token}`;
    const clientName = user.name || "Client";

    const emailResult =
      await this.emailService.sendClientEmailVerificationEmail(
        email,
        clientName,
        verificationUrl,
      );
    if (!emailResult.success) {
      this.logger.warn(
        `Failed to send client email verification to ${email}: ${emailResult.error}`,
      );
    }
  }

  async verifyClientEmail(token: string) {
    const trimmed = (token || "").trim();
    if (!trimmed) {
      throw new BadRequestException("Verification token is required");
    }

    const user = await this.userRepo.findOne({
      where: { emailVerificationToken: trimmed },
    });
    if (!user) {
      throw new NotFoundException("Invalid or expired verification link");
    }
    if (
      !user.emailVerificationExpiresAt ||
      user.emailVerificationExpiresAt.getTime() < Date.now()
    ) {
      throw new BadRequestException(
        "Verification link has expired. Please request a new verification email.",
      );
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationExpiresAt = null;
    await this.userRepo.save(user);

    return {
      message: "Email verified successfully",
      email: user.email,
      name: user.name,
    };
  }
}
