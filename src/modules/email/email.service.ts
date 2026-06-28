import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as nodemailer from "nodemailer";
import {
  loginOtpHtml,
  passwordResetOtpHtml,
  passwordResetConfirmHtml,
  accountCredentialsHtml,
  passwordUpdateHtml,
  employeeUpdateHtml,
  announcementHtml,
  workOrderEmailHtml,
  deviceDeletionRequestHtml,
  companyActivationHtml,
  clientEmailVerificationHtml,
  employeeEmailVerificationHtml,
  WorkOrderEmailData,
  AccountCredentialsData,
  EmployeeUpdateData,
  planExpiryHtml,
} from "./email.template";

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private hasCredentials: boolean = false;
  private readonly CC_EMAIL = [
    "akgupta.ch@gmail.com",
    "info.developer.email@gmail.com",
  ];

  constructor(private readonly configService: ConfigService) {
    this.initializeTransporter();
  }

  private initializeTransporter() {
    try {
      this.logger.log("📧 Initializing email service...");

      const emailUser =
        this.configService.get<string>("EMAIL_USER") ||
        "ezattain@mail.ezattain.com";
      const rawPassword =
        this.configService.get<string>("EMAIL_PASSWORD") || "ezattain@9456#";
      const emailPassword = rawPassword.replace(/\s+/g, "");
      const emailHostEnv = this.configService.get<string>("EMAIL_HOST");
      const emailHost =
        (emailHostEnv && emailHostEnv.trim()) || "smtp.mailgun.org";
      const emailPortEnv = this.configService.get<string>("EMAIL_PORT");
      const emailPort = emailPortEnv ? parseInt(emailPortEnv, 10) : 587;
      const emailSecureEnv = this.configService.get<string>("EMAIL_SECURE");
      const emailSecure = emailSecureEnv === "true" || emailPort === 465;

      this.hasCredentials = !!(emailUser && emailPassword);

      if (!this.hasCredentials || !emailHost) {
        this.logger.warn(
          "⚠️ Email service initialized in DEMO MODE (no credentials provided)",
        );
        return;
      }

      const transporterConfig: any = {
        host: emailHost,
        port: emailPort,
        secure: emailSecure,
        auth: { user: emailUser, pass: emailPassword },
      };
      if (!emailSecure && (emailPort === 587 || emailPort === 2525)) {
        transporterConfig.requireTLS = true;
      }

      this.transporter = nodemailer.createTransport(transporterConfig);
      this.logger.log(
        `✅ Email service initialized — ${emailHost}:${emailPort} | ${emailUser}`,
      );

      this.transporter
        .verify()
        .then(() => this.logger.log("✅ Email transporter connection verified"))
        .catch((e) =>
          this.logger.warn(`⚠️ Transporter verify failed: ${e.message}`),
        );
    } catch (error) {
      this.logger.error(
        `❌ Error initializing email service: ${error.message}`,
      );
      this.transporter = null;
    }
  }

  async verifyConnection() {
    try {
      if (!this.transporter)
        throw new Error("Email transporter not initialized");
      await this.transporter.verify();
      return { success: true, message: "Email service is ready" };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // ─── Core send helper ────────────────────────────────────────────────────
  private async _send(options: {
    to: string | string[];
    subject: string;
    html: string;
    text?: string;
    fromEmail?: string;
    fromName?: string;
    cc?: string | string[];
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.transporter) {
      this.initializeTransporter();
      if (!this.transporter) {
        this.logger.error("❌ Email transporter not initialized.");
        return { success: false, error: "Email transporter not initialized." };
      }
    }

    const fromEmail =
      options.fromEmail ||
      this.configService.get<string>("EMAIL_USER") ||
      "noreply@ezattain.com";
    const fromName = options.fromName || "EZAttain";

    const ccList: string[] = options.cc
      ? [
          ...(Array.isArray(options.cc) ? options.cc : [options.cc]),
          ...this.CC_EMAIL,
        ]
      : [...this.CC_EMAIL];

    try {
      const info = await this.transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: options.to,
        cc: ccList,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });
      this.logger.log(
        `✅ Email sent → ${JSON.stringify(options.to)} | ${info.messageId}`,
      );
      return { success: true, messageId: info.messageId };
    } catch (error) {
      this.logger.error(`❌ Email send failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  // ─── 1. Login OTP ────────────────────────────────────────────────────────
  async sendLoginOtpEmail(
    to: string,
    otp: string,
    userName?: string,
    expiresInMinutes = 10,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(`📧 DEMO MODE — Login OTP to ${to}: ${otp}`);
      return { success: true };
    }
    const text = [
      `Your EzAttain Verification Code is: ${otp}`,
      "",
      `This code will expire in ${expiresInMinutes} minutes for your security purposes.`,
      "Please do not share this code with anyone.",
    ].join("\n");
    return this._send({
      to,
      subject: "Login Verification Code — EZAttain",
      html: loginOtpHtml(otp, userName, expiresInMinutes),
      text,
    });
  }

  // ─── 2. Password Reset OTP ───────────────────────────────────────────────
  async sendPasswordResetOtpEmail(
    to: string,
    otp: string,
    userName: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(`📧 DEMO MODE — Reset OTP to ${to}: ${otp}`);
      return { success: true };
    }
    return this._send({
      to,
      subject: "Password Reset Code — EZAttain",
      html: passwordResetOtpHtml(otp, userName),
      text: `Your EZAttain password reset OTP: ${otp}. Expires in 10 minutes.`,
    });
  }

  // ─── 3. Password Reset Confirmation ─────────────────────────────────────
  async sendPasswordResetConfirmEmail(
    to: string,
    userName: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(`📧 DEMO MODE — Password reset confirm to ${to}`);
      return { success: true };
    }
    return this._send({
      to,
      subject: "Your Password Has Been Reset — EZAttain",
      html: passwordResetConfirmHtml(userName),
      text: `Hello ${userName}, your EZAttain password was reset successfully.`,
    });
  }

  // ─── 4. Account Credentials (create / update) ────────────────────────────
  async sendAccountCredentialsEmail(
    to: string,
    name: string,
    email: string,
    password: string,
    type: "created" | "updated",
    role: "employee" | "facility" | "shelter" = "employee",
    employeeData?: {
      phone?: string;
      department?: string;
      sex?: number;
      status?: string;
    },
    fromEmail?: string,
    fromName?: string,
  ): Promise<{
    success: boolean;
    messageId?: string;
    demo?: boolean;
    error?: string;
  }> {
    if (!this.hasCredentials || !this.transporter) {
      this.logger.log(`📧 DEMO MODE — Account ${type} credentials to ${to}`);
      return { success: true, demo: true };
    }
    const data: AccountCredentialsData = {
      name,
      email,
      password,
      type,
      role,
      phone: employeeData?.phone,
      department: employeeData?.department,
      status: employeeData?.status,
    };
    const roleLabel = role === "employee" ? "Employee" : "Facility";
    const result = await this._send({
      to,
      subject: `Account ${type === "created" ? "Created" : "Updated"} — EZAttain ${roleLabel} Account`,
      html: accountCredentialsHtml(data),
      text: `Hello ${name}, your ${roleLabel} account has been ${type}. Email: ${email} | Password: ${password}`,
      fromEmail,
      fromName,
    });
    return result;
  }

  // ─── 5. Password Update (admin-initiated) ────────────────────────────────
  async sendPasswordUpdateEmail(
    to: string,
    name: string,
    email: string,
    password: string,
    role: "employee" | "facility" | "shelter" = "employee",
  ): Promise<{
    success: boolean;
    messageId?: string;
    demo?: boolean;
    error?: string;
  }> {
    if (!this.hasCredentials || !this.transporter) {
      this.logger.log(`📧 DEMO MODE — Password update to ${to}`);
      return { success: true, demo: true };
    }
    return this._send({
      to,
      subject: "Password Updated — EZAttain Account",
      html: passwordUpdateHtml(name, email, password, role),
      text: `Hello ${name}, your EZAttain password was updated. New password: ${password}`,
    });
  }

  // ─── 6. Employee Update ──────────────────────────────────────────────────
  async sendEmployeeUpdateEmail(
    to: string,
    name: string,
    updatedData: {
      email?: string;
      fullName?: string;
      phone?: string;
      department?: string;
      sex?: number;
      status?: string;
      isActive?: boolean;
      password?: string;
    },
    oldData: {
      email?: string;
      fullName?: string;
      phone?: string;
      department?: string;
      sex?: number;
      status?: string;
      isActive?: boolean;
    },
  ): Promise<{
    success: boolean;
    messageId?: string;
    demo?: boolean;
    error?: string;
  }> {
    if (!this.hasCredentials || !this.transporter) {
      this.logger.log(`📧 DEMO MODE — Employee update to ${to}`);
      return { success: true, demo: true };
    }

    // Build plain-text change strings (HTML stripped in template)
    const changes: string[] = [];
    if (updatedData.fullName && updatedData.fullName !== oldData.fullName)
      changes.push(
        `<strong>Name:</strong> ${oldData.fullName || "N/A"} → ${updatedData.fullName}`,
      );
    if (updatedData.email && updatedData.email !== oldData.email)
      changes.push(
        `<strong>Email:</strong> ${oldData.email || "N/A"} → ${updatedData.email}`,
      );
    if (updatedData.phone && updatedData.phone !== oldData.phone)
      changes.push(
        `<strong>Phone:</strong> ${oldData.phone || "N/A"} → ${updatedData.phone}`,
      );
    if (
      updatedData.department !== undefined &&
      updatedData.department !== oldData.department
    )
      changes.push(
        `<strong>Department:</strong> ${oldData.department || "N/A"} → ${updatedData.department || "N/A"}`,
      );
    if (updatedData.sex !== undefined && updatedData.sex !== oldData.sex)
      changes.push(
        `<strong>Gender:</strong> ${oldData.sex === 0 ? "Male" : "Female"} → ${updatedData.sex === 0 ? "Male" : "Female"}`,
      );
    if (updatedData.status && updatedData.status !== oldData.status)
      changes.push(
        `<strong>Status:</strong> ${oldData.status || "N/A"} → ${updatedData.status}`,
      );
    if (
      updatedData.isActive !== undefined &&
      updatedData.isActive !== oldData.isActive
    )
      changes.push(
        `<strong>Account:</strong> ${oldData.isActive ? "Active" : "Inactive"} → ${updatedData.isActive ? "Active" : "Inactive"}`,
      );
    if (updatedData.password)
      changes.push(`<strong>Password</strong> has been updated`);

    const finalName = updatedData.fullName || oldData.fullName || name;
    const finalEmail = updatedData.email || oldData.email || to;

    return this._send({
      to: finalEmail,
      subject: "Account Updated — EZAttain Employee Profile",
      html: employeeUpdateHtml(
        finalName,
        finalEmail,
        updatedData as EmployeeUpdateData,
        oldData as Partial<EmployeeUpdateData>,
        changes,
      ),
      text: `Hello ${finalName}, your EZAttain employee profile has been updated.`,
    });
  }

  // ─── 7. Announcement ────────────────────────────────────────────────────
  async sendAnnouncementEmail(
    to: string,
    subject: string,
    message: string,
    fromEmail?: string,
    fromName?: string,
  ): Promise<{
    success: boolean;
    messageId?: string;
    demo?: boolean;
    error?: string;
  }> {
    if (!this.hasCredentials || !this.transporter) {
      this.logger.log(`📧 DEMO MODE — Announcement to ${to}: ${subject}`);
      return { success: true, demo: true };
    }
    return this._send({
      to,
      subject,
      html: announcementHtml(subject, message),
      text: `${subject}\n\n${message}`,
      fromEmail,
      fromName,
    });
  }

  // ─── 8. Work Order Updated (bulk notify) ─────────────────────────────────
  async sendWorkOrderUpdatedEmail(
    to: string,
    data: WorkOrderEmailData,
    fromEmail?: string,
    fromName?: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    return this._send({
      to,
      subject: `Work Order Updated — ${data.title}${data.category ? ` [${data.category}]` : ""}`,
      html: workOrderEmailHtml({ ...data, mode: "updated" }),
      text: `Work Order Updated: ${data.title}\nFacility: ${data.facility || "N/A"}`,
      fromEmail,
      fromName,
    });
  }

  // ─── 9. Work Order Details (manual send) ─────────────────────────────────
  async sendWorkOrderDetailsEmail(
    to: string,
    data: WorkOrderEmailData,
    fromEmail?: string,
    fromName?: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    return this._send({
      to,
      subject: `Work Order Details — ${data.title}${data.category ? ` [${data.category}]` : ""}`,
      html: workOrderEmailHtml({ ...data, mode: "details" }),
      text: `Work Order Details: ${data.title}\nFacility: ${data.facility || "N/A"}`,
      fromEmail,
      fromName,
    });
  }

  // ─── 10. Device Deletion Request ─────────────────────────────────────────
  async sendDeviceDeletionRequestEmail(
    facilityName: string,
    facilityCode: string,
    deviceName: string,
    deviceSeries: string,
    facilityId: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    return this._send({
      to: "info@ezattain.com",
      subject: `Device Deletion Request — ${facilityName}`,
      html: deviceDeletionRequestHtml(
        facilityName,
        facilityCode,
        deviceName,
        deviceSeries,
        facilityId,
      ),
      text: `Device deletion request from ${facilityName} (${facilityCode}) for device ${deviceName} (series: ${deviceSeries}).`,
    });
  }

  // ─── 11. Company Registration Activation ───────────────────────────────────
  async sendCompanyActivationEmail(
    to: string,
    userName: string,
    companyName: string,
    activationUrl: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(
        `📧 DEMO MODE — Company activation link to ${to}: ${activationUrl}`,
      );
      return { success: true };
    }
    return this._send({
      to,
      subject: "Your EZAttain Company Registration Was Approved",
      html: companyActivationHtml(userName, companyName, activationUrl),
      text: `Your company registration for ${companyName} was approved. Activate your account: ${activationUrl}`,
    });
  }

  // ─── 12. Employee Email Verification ─────────────────────────────────────────
  async sendEmployeeEmailVerificationEmail(
    to: string,
    employeeName: string,
    verificationUrl: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(
        `📧 DEMO MODE — Employee email verification link to ${to}: ${verificationUrl}`,
      );
      return { success: true };
    }
    return this._send({
      to,
      subject: "Verify your email — EZAttain",
      html: employeeEmailVerificationHtml(employeeName, verificationUrl),
      text: `Please verify your email for your EZAttain employee profile: ${verificationUrl}`,
    });
  }

  // ─── 13. Client Email Verification ─────────────────────────────────────────
  async sendClientEmailVerificationEmail(
    to: string,
    clientName: string,
    verificationUrl: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(
        `📧 DEMO MODE — Client email verification link to ${to}: ${verificationUrl}`,
      );
      return { success: true };
    }
    return this._send({
      to,
      subject: "Verify your email — EZAttain",
      html: clientEmailVerificationHtml(clientName, verificationUrl),
      text: `Please verify your email for your EZAttain client profile: ${verificationUrl}`,
    });
  }

  // ─── Generic sendEmail (backward compat for any ad-hoc emails) ───────────
  async sendEmail(options: {
    to: string;
    subject: string;
    html?: string;
    text?: string;
    fromEmail?: string;
    fromName?: string;
    cc?: string | string[];
  }): Promise<{
    success: boolean;
    messageId?: string;
    message?: string;
    error?: string;
  }> {
    const result = await this._send({
      to: options.to,
      subject: options.subject,
      html: options.html || options.text || "",
      text: options.text,
      fromEmail: options.fromEmail,
      fromName: options.fromName,
      cc: options.cc,
    });
    return {
      ...result,
      message: result.success
        ? "Email sent successfully"
        : "Failed to send email",
    };
  }

  // ─── 14. Plan Expiry Notification ──────────────────────────────────────────
  async sendPlanExpiryEmail(
    to: string,
    companyName: string,
    planName: string,
    daysLeft: number,
    endDate: string,
    renewalLink: string,
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    if (!this.hasCredentials) {
      this.logger.log(
        `📧 DEMO MODE — Plan expiry notification to ${to}: ${planName} expires in ${daysLeft} days`,
      );
      return { success: true };
    }
    const isExpired = daysLeft <= 0;
    const subject = isExpired 
      ? `Action Required: Your EZAttain Plan Has Expired` 
      : `Reminder: Your EZAttain Plan Expires in ${daysLeft} Day(s)`;
    return this._send({
      to,
      subject,
      html: planExpiryHtml(companyName, planName, daysLeft, endDate, renewalLink),
      text: `Hello ${companyName}, your EZAttain plan '${planName}' ${isExpired ? 'has expired' : `will expire in ${daysLeft} days`}.`,
    });
  }
}
