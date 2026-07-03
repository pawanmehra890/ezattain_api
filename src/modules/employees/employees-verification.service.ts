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
import { AuthUser } from "../auth/entities/auth-user.entity";

interface EmployeePhoneOtpEntry {
  otp: string;
  expiresAt: number;
  verified: boolean;
  countryCode: string;
  phone: string;
}

@Injectable()
export class EmployeesVerificationService {
  private readonly logger = new Logger(EmployeesVerificationService.name);
  private readonly SHORT_OTP_EXPIRY_MS = 2 * 60 * 1000;
  private readonly VERIFIED_WINDOW_MS = 10 * 60 * 1000;
  private readonly EMAIL_TOKEN_EXPIRY_MS = 24 * 60 * 60 * 1000;
  private readonly employeePhoneOtpStore = new Map<
    string,
    EmployeePhoneOtpEntry
  >();
  private readonly employeeWhatsappOtpStore = new Map<
    string,
    EmployeePhoneOtpEntry
  >();

  constructor(
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
    @InjectRepository(AuthUser)
    private readonly authUserRepo: Repository<AuthUser>,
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

  async sendEmployeePhoneOtp(phone: string, countryCode?: string) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const otp = this.generateOtp();
    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    this.employeePhoneOtpStore.set(key, {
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
      this.employeePhoneOtpStore.delete(key);
      throw new BadRequestException(
        smsResult.error || "Failed to send OTP SMS",
      );
    }

    this.logger.log(`Employee phone OTP sent to ${smsTo}`);
    return {
      message: "OTP has been sent to the phone number.",
      phone: normalized.phone,
      countryCode: normalized.countryCode,
      expiresIn: "2 minutes",
    };
  }

  private assertPhoneVerifiedForSave(
    phone: string,
    countryCode: string | undefined,
    phoneOtp: string | undefined,
  ) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    const entry = this.employeePhoneOtpStore.get(key);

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
      this.employeePhoneOtpStore.set(key, entry);
      return normalized;
    }

    if (!entry?.verified || entry.expiresAt < Date.now()) {
      throw new BadRequestException(
        "Phone number must be verified with OTP before saving",
      );
    }

    return normalized;
  }

  async verifyEmployeePhoneOtp(
    employeeId: string | undefined,
    phone: string,
    countryCode: string | undefined,
    otp: string,
  ) {
    if (!otp?.trim()) {
      throw new BadRequestException("OTP is required");
    }
    const normalized = this.assertPhoneVerifiedForSave(phone, countryCode, otp);

    if (employeeId?.trim()) {
      const user = await this.findEmployeeById(employeeId);
      user.mobileNumber = normalized.phone;
      user.countryCode = normalized.countryCode;
      user.isPhoneVerified = true;
      await this.authUserRepo.save(user);
    }

    return { message: "Phone number verified successfully" };
  }

  async sendEmployeeWhatsappOtp(phone: string, countryCode?: string) {
    const normalized = this.normalizePhoneFields(phone, countryCode);
    if (!normalized.phone) {
      throw new BadRequestException("Phone number is required");
    }

    const otp = this.generateOtp();
    const key = this.phoneKey(normalized.countryCode, normalized.phone);
    this.employeeWhatsappOtpStore.set(key, {
      otp,
      expiresAt: Date.now() + this.SHORT_OTP_EXPIRY_MS,
      verified: false,
      countryCode: normalized.countryCode,
      phone: normalized.phone,
    });

    const to = this.formatFullPhone(normalized.phone, normalized.countryCode);
    const result = await this.smsService.sendWhatsappOtp(to, otp);
    if (!result.success) {
      this.employeeWhatsappOtpStore.delete(key);
      throw new BadRequestException(
        result.error || "Failed to send WhatsApp OTP",
      );
    }

    this.logger.log(`Employee WhatsApp OTP sent to ${to}`);
    return {
      message: "OTP has been sent via WhatsApp.",
      phone: normalized.phone,
      countryCode: normalized.countryCode,
      expiresIn: "2 minutes",
    };
  }

  async verifyEmployeeWhatsappOtp(
    employeeId: string | undefined,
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
    const entry = this.employeeWhatsappOtpStore.get(key);
    if (!entry || entry.otp !== otp.trim()) {
      throw new BadRequestException("Invalid OTP");
    }
    if (entry.expiresAt < Date.now()) {
      this.employeeWhatsappOtpStore.delete(key);
      throw new BadRequestException(
        "OTP has expired. Please request a new code.",
      );
    }

    this.employeeWhatsappOtpStore.delete(key);

    if (employeeId?.trim()) {
      const user = await this.findEmployeeById(employeeId);
      user.whatsappNumber = normalized.phone;
      user.whatsappCountryCode = normalized.countryCode;
      user.isWhatsappVerified = true;
      await this.authUserRepo.save(user);
    }

    return { message: "WhatsApp number verified successfully" };
  }

  private async findEmployeeById(employeeId: string): Promise<AuthUser> {
    const user = await this.authUserRepo
      .createQueryBuilder("u")
      .where("u.id = :id", { id: employeeId })
      .andWhere(`u.role = 'staff'`)
      .andWhere("(u.isDeleted = false OR u.isInvited = true)")
      .getOne();
    if (!user) {
      throw new NotFoundException(`Employee with ID ${employeeId} not found`);
    }
    return user;
  }

  async sendEmployeeEmailVerificationById(employeeId: string, email?: string) {
    const user = await this.findEmployeeById(employeeId);

    const trimmedEmail = (email || "").trim();
    if (trimmedEmail) {
      user.email = trimmedEmail.toLowerCase();
    }
    if (!(user.email || "").trim()) {
      throw new BadRequestException("Email is required");
    }

    await this.sendEmployeeEmailVerification(user);
    return {
      message:
        "Verification email sent. The employee must click the link in the email to verify.",
      email: user.email,
    };
  }

  async sendEmployeeEmailVerification(user: AuthUser) {
    const email = (user.email || "").trim();
    if (!email) return;

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + this.EMAIL_TOKEN_EXPIRY_MS);
    user.isEmailVerified = false;
    user.emailVerificationToken = token;
    user.emailVerificationExpiresAt = expiresAt;
    await this.authUserRepo.save(user);

    const frontendUrl = (
      this.configService.get<string>("FRONTEND_URL") || "http://localhost:3000"
    ).replace(/\/$/, "");
    const verificationUrl = `${frontendUrl}/verify-employee-email?token=${token}`;
    const employeeName =
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      "Employee";

    const emailResult =
      await this.emailService.sendEmployeeEmailVerificationEmail(
        email,
        employeeName,
        verificationUrl,
      );
    if (!emailResult.success) {
      this.logger.warn(
        `Failed to send employee email verification to ${email}: ${emailResult.error}`,
      );
    }
  }

  async verifyEmployeeEmail(token: string) {
    const trimmed = (token || "").trim();
    if (!trimmed) {
      throw new BadRequestException("Verification token is required");
    }

    const user = await this.authUserRepo.findOne({
      where: { emailVerificationToken: trimmed, role: "staff" },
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
    await this.authUserRepo.save(user);

    const name =
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.email;
    return {
      message: "Email verified successfully",
      email: user.email,
      name,
    };
  }
}
