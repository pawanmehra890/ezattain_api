import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private hasCredentials: boolean = false;
  private readonly CC_EMAIL = ['akgupta.ch@gmail.com', 'paritoshkhubchandani2@gmail.com'];

  constructor(private readonly configService: ConfigService) {
    this.initializeTransporter();
  }

  /**
   * Initialize nodemailer transporter
   */
  private initializeTransporter() {
    try {
      this.logger.log('📧 Initializing email service...');

      // Email configuration from environment variables
      // Default: Mailgun SMTP settings
      const emailUser = this.configService.get<string>('EMAIL_USER') || 'ezattain@mail.ezattain.com';
      const rawPassword = this.configService.get<string>('EMAIL_PASSWORD') || 'ezattain@9456#';
      const emailPassword = rawPassword.replace(/\s+/g, ''); // Remove all spaces

      // Mailgun SMTP host
      const emailHostEnv = this.configService.get<string>('EMAIL_HOST');
      const emailHost = (emailHostEnv && emailHostEnv.trim()) || 'smtp.mailgun.org';

      this.logger.log(`   Email User: ${emailUser}`);
      this.logger.log(`   Email Host: ${emailHost}`);

      // Mailgun ports: 25, 587, 2525 (TLS), and 465 (SSL/TLS)
      // Default to 587 (TLS) or 465 (SSL) if specified
      const emailPortEnv = this.configService.get<string>('EMAIL_PORT');
      const emailPort = emailPortEnv ? parseInt(emailPortEnv, 10) : 587;

      // Determine secure based on port: 465 = SSL/TLS (secure: true), others = TLS (secure: false, requiresTLS: true)
      const emailSecureEnv = this.configService.get<string>('EMAIL_SECURE');
      const emailSecure = emailSecureEnv === 'true' || emailPort === 465;

      this.hasCredentials = !!(emailUser && emailPassword);

      if (!this.hasCredentials || !emailHost) {
        this.logger.warn('⚠️ Email service initialized in DEMO MODE (no credentials provided)');
        this.logger.warn('   Notifications will be logged to console instead of being sent via email');
        return;
      }

      // Create transporter with Mailgun configuration
      // For ports 587, 2525: use TLS (secure: false, requiresTLS: true)
      // For port 465: use SSL/TLS (secure: true)
      const transporterConfig: any = {
        host: emailHost,
        port: emailPort,
        secure: emailSecure, // true for 465, false for 587/2525
        auth: {
          user: emailUser,
          pass: emailPassword,
        },
      };

      // For TLS ports (587, 2525), enable requireTLS
      if (!emailSecure && (emailPort === 587 || emailPort === 2525)) {
        transporterConfig.requireTLS = true;
      }

      this.transporter = nodemailer.createTransport(transporterConfig);

      // Verify transporter was created
      if (!this.transporter) {
        this.logger.error('❌ Failed to create email transporter');
        this.transporter = null;
        return;
      }

      this.logger.log('✅ Email service initialized (Mailgun SMTP)');
      this.logger.log(`   Host: ${emailHost}:${emailPort}`);
      this.logger.log(`   User: ${emailUser}`);
      this.logger.log(`   Secure: ${emailSecure ? 'SSL/TLS' : 'TLS'}`);

      // Test connection (non-blocking)
      this.transporter.verify().then(() => {
        this.logger.log('✅ Email transporter connection verified');
      }).catch((verifyError) => {
        this.logger.warn(`⚠️ Email transporter verification failed: ${verifyError.message}`);
        this.logger.warn('   Email service will still attempt to send emails');
      });
    } catch (error) {
      this.logger.error(`❌ Error initializing email service: ${error.message}`);
      this.logger.error(`   Stack: ${error.stack}`);
      this.transporter = null;
    }
  }

  /**
   * Verify email transporter configuration
   */
  async verifyConnection() {
    try {
      if (!this.transporter) {
        throw new Error('Email transporter not initialized');
      }
      await this.transporter.verify();
      return { success: true, message: 'Email service is ready' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  /**
   * Send account credentials notification email
   * @param to - Recipient email address
   * @param name - Recipient name
   * @param email - Account email
   * @param password - Account password (plain text)
   * @param type - 'created' or 'updated'
   * @param role - 'employee' or 'shelter'
   * @param employeeData - Optional additional employee data (phone, department, etc.)
   * @param fromEmail - Optional custom "from" email address
   * @param fromName - Optional custom "from" name
   */
  async sendAccountCredentialsEmail(
    to: string,
    name: string,
    email: string,
    password: string,
    type: 'created' | 'updated',
    role: 'employee' | 'shelter' = 'employee',
    employeeData?: {
      phone?: string;
      department?: string;
      sex?: number;
      status?: string;
    },
    fromEmail?: string,
    fromName?: string,
  ) {
    try {
      // If no credentials, run in demo mode (log to console)
      if (!this.hasCredentials || !this.transporter) {
        this.logger.log('📧 DEMO MODE: Email not sent (credentials not configured)');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log(`📬 ACCOUNT ${type.toUpperCase()} NOTIFICATION`);
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log(`To: ${to}`);
        this.logger.log(`Name: ${name}`);
        this.logger.log(`Email: ${email}`);
        this.logger.log(`Password: ${password}`);
        this.logger.log(`Role: ${role}`);
        this.logger.log('═══════════════════════════════════════════════════════');
        return {
          success: true,
          demo: true,
          message: `Account ${type} notification (demo mode - check console)`,
        };
      }

      const actionText = type === 'created' ? 'created' : 'updated';
      const actionTitle = type === 'created' ? 'Account Created' : 'Account Updated';
      const roleText = role === 'employee' ? 'Employee' : 'Shelter';

      // Use custom fromEmail/fromName if provided, otherwise use default
      const customFromEmail = fromEmail || this.configService.get<string>('EMAIL_USER') || 'noreply@ezattain.com';
      const customFromName = fromName || 'Ezattain Admin';

      const mailOptions = {
        from: `"${customFromName}" <${customFromEmail}>`,
        to: to,
        cc: this.CC_EMAIL,
        subject: `${actionTitle} - Ezattain ${roleText} Account`,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${actionTitle}</title>
          </head>
          <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
            </div>
            <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
              <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">${actionTitle}</h2>
              <p style="font-size: 16px; color: #555;">Hello <strong>${name}</strong>,</p>
              <p style="font-size: 16px; color: #555;">
                Your ${roleText.toLowerCase()} account has been ${actionText} successfully. Below are your login credentials:
              </p>
              
              <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
                <table style="width: 100%; border-collapse: collapse;">
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333; width: 120px;">Full Name:</td>
                    <td style="padding: 10px 0; color: #555;">${name}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">Email:</td>
                    <td style="padding: 10px 0; color: #555;">${email}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">Password:</td>
                    <td style="padding: 10px 0; color: #555; font-family: monospace; font-size: 16px; letter-spacing: 2px;">${password}</td>
                  </tr>
                  ${employeeData && employeeData.phone ? `
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">Phone:</td>
                    <td style="padding: 10px 0; color: #555;">${employeeData.phone}</td>
                  </tr>
                  ` : ''}
                  ${employeeData && employeeData.department ? `
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">Department:</td>
                    <td style="padding: 10px 0; color: #555;">${employeeData.department}</td>
                  </tr>
                  ` : ''}
                  ${employeeData && employeeData.status ? `
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">Status:</td>
                    <td style="padding: 10px 0; color: #555;">${employeeData.status}</td>
                  </tr>
                  ` : ''}
                </table>
              </div>

              <div style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; color: #856404; font-size: 14px;">
                  <strong>⚠️ Security Notice:</strong> Please change your password after your first login for security purposes.
                </p>
              </div>

              <p style="font-size: 16px; color: #555; margin-top: 30px;">
                You can now log in to your Ezattain account using these credentials.
              </p>

              <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
              
              <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                This is an automated message from Ezattain. Please do not reply to this email.<br>
                If you did not expect this email, please contact your administrator.
              </p>
            </div>
          </body>
          </html>
        `,
        text: `
          ${actionTitle} - Ezattain ${roleText} Account

          Hello ${name},

          Your ${roleText.toLowerCase()} account has been ${actionText} successfully. Below are your account details:

          Full Name: ${name}
          Email: ${email}
          Password: ${password}
          ${employeeData && employeeData.phone ? `Phone: ${employeeData.phone}\n` : ''}${employeeData && employeeData.department ? `Department: ${employeeData.department}\n` : ''}${employeeData && employeeData.status ? `Status: ${employeeData.status}\n` : ''}

          ⚠️ Security Notice: Please change your password after your first login for security purposes.

          You can now log in to your Ezattain account using these credentials.

          This is an automated message from Ezattain. Please do not reply to this email.
          If you did not expect this email, please contact your administrator.
        `,
      };

      const info = await this.transporter.sendMail(mailOptions);

      this.logger.log(`✅ Account ${type} notification email sent successfully`);
      this.logger.log(`   To: ${to}`);
      this.logger.log(`   Message ID: ${info.messageId}`);

      return {
        success: true,
        messageId: info.messageId,
        message: `Account ${type} notification email sent successfully`,
      };
    } catch (error) {
      this.logger.error(`❌ Error sending account ${type} notification email: ${error.message}`);

      return {
        success: false,
        error: error.message,
        message: `Failed to send account ${type} notification email`,
      };
    }
  }

  /**
   * Send password update notification email
   * @param to - Recipient email address
   * @param name - Recipient name
   * @param email - Account email
   * @param password - New password (plain text)
   * @param role - 'employee' or 'shelter'
   */
  async sendPasswordUpdateEmail(
    to: string,
    name: string,
    email: string,
    password: string,
    role: 'employee' | 'shelter' = 'employee',
  ) {
    try {
      // If no credentials, run in demo mode (log to console)
      if (!this.hasCredentials || !this.transporter) {
        this.logger.log('📧 DEMO MODE: Email not sent (credentials not configured)');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log('📬 PASSWORD UPDATE NOTIFICATION');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log(`To: ${to}`);
        this.logger.log(`Name: ${name}`);
        this.logger.log(`Email: ${email}`);
        this.logger.log(`New Password: ${password}`);
        this.logger.log(`Role: ${role}`);
        this.logger.log('═══════════════════════════════════════════════════════');
        return {
          success: true,
          demo: true,
          message: 'Password update notification (demo mode - check console)',
        };
      }

      const roleText = role === 'employee' ? 'Employee' : 'Shelter';

      const mailOptions = {
        from: `"Ezattain Admin" <${this.configService.get<string>('EMAIL_USER') || 'noreply@ezattain.com'}>`,
        to: to,
        cc: this.CC_EMAIL,
        subject: 'Password Updated - Ezattain Account',
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Password Updated</title>
          </head>
          <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
            </div>
            <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
              <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">Password Updated</h2>
              <p style="font-size: 16px; color: #555;">Hello <strong>${name}</strong>,</p>
              <p style="font-size: 16px; color: #555;">
                Your ${roleText.toLowerCase()} account password has been updated. Your new login credentials are:
              </p>
              
              <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
                <table style="width: 100%; border-collapse: collapse;">
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333; width: 120px;">Email:</td>
                    <td style="padding: 10px 0; color: #555;">${email}</td>
                  </tr>
                  <tr>
                    <td style="padding: 10px 0; font-weight: bold; color: #333;">New Password:</td>
                    <td style="padding: 10px 0; color: #555; font-family: monospace; font-size: 16px; letter-spacing: 2px;">${password}</td>
                  </tr>
                </table>
              </div>

              <div style="background-color: #d1ecf1; border: 1px solid #0c5460; border-radius: 8px; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; color: #0c5460; font-size: 14px;">
                  <strong>ℹ️ Information:</strong> Your password has been changed by an administrator. Please use this new password to log in.
                </p>
              </div>

              <p style="font-size: 16px; color: #555; margin-top: 30px;">
                You can now log in to your Ezattain account using your email and the new password above.
              </p>

              <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
              
              <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                This is an automated message from Ezattain. Please do not reply to this email.<br>
                If you did not request this password change, please contact your administrator immediately.
              </p>
            </div>
          </body>
          </html>
        `,
        text: `
          Password Updated - Ezattain Account

          Hello ${name},

          Your ${roleText.toLowerCase()} account password has been updated. Your new login credentials are:

          Email: ${email}
          New Password: ${password}

          ℹ️ Information: Your password has been changed by an administrator. Please use this new password to log in.

          You can now log in to your Ezattain account using your email and the new password above.

          This is an automated message from Ezattain. Please do not reply to this email.
          If you did not request this password change, please contact your administrator immediately.
        `,
      };

      const info = await this.transporter.sendMail(mailOptions);

      this.logger.log(`✅ Password update notification email sent successfully`);
      this.logger.log(`   To: ${to}`);
      this.logger.log(`   Message ID: ${info.messageId}`);

      return {
        success: true,
        messageId: info.messageId,
        message: 'Password update notification email sent successfully',
      };
    } catch (error) {
      this.logger.error(`❌ Error sending password update notification email: ${error.message}`);

      return {
        success: false,
        error: error.message,
        message: 'Failed to send password update notification email',
      };
    }
  }

  /**
   * Send employee update notification email with all updated information
   * @param to - Recipient email address
   * @param name - Employee name
   * @param updatedData - Object containing updated employee data
   * @param oldData - Object containing old employee data (for comparison)
   */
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
  ) {
    try {
      // If no credentials, run in demo mode (log to console)
      if (!this.hasCredentials || !this.transporter) {
        this.logger.log('📧 DEMO MODE: Email not sent (credentials not configured)');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log('📬 EMPLOYEE UPDATE NOTIFICATION');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log(`To: ${to}`);
        this.logger.log(`Name: ${name}`);
        this.logger.log('Updated Data:', JSON.stringify(updatedData, null, 2));
        this.logger.log('═══════════════════════════════════════════════════════');
        return {
          success: true,
          demo: true,
          message: 'Employee update notification (demo mode - check console)',
        };
      }

      // Build the changes list
      const changes: string[] = [];
      if (updatedData.fullName && updatedData.fullName !== oldData.fullName) {
        changes.push(`<strong>Name:</strong> ${oldData.fullName || 'N/A'} → ${updatedData.fullName}`);
      }
      if (updatedData.email && updatedData.email !== oldData.email) {
        changes.push(`<strong>Email:</strong> ${oldData.email || 'N/A'} → ${updatedData.email}`);
      }
      if (updatedData.phone && updatedData.phone !== oldData.phone) {
        changes.push(`<strong>Phone:</strong> ${oldData.phone || 'N/A'} → ${updatedData.phone}`);
      }
      if (updatedData.department !== undefined && updatedData.department !== oldData.department) {
        changes.push(`<strong>Department:</strong> ${oldData.department || 'N/A'} → ${updatedData.department || 'N/A'}`);
      }
      if (updatedData.sex !== undefined && updatedData.sex !== oldData.sex) {
        const oldSex = oldData.sex === 0 ? 'Male' : oldData.sex === 1 ? 'Female' : 'N/A';
        const newSex = updatedData.sex === 0 ? 'Male' : updatedData.sex === 1 ? 'Female' : 'N/A';
        changes.push(`<strong>Gender:</strong> ${oldSex} → ${newSex}`);
      }
      if (updatedData.status && updatedData.status !== oldData.status) {
        changes.push(`<strong>Status:</strong> ${oldData.status || 'N/A'} → ${updatedData.status}`);
      }
      if (updatedData.isActive !== undefined && updatedData.isActive !== oldData.isActive) {
        changes.push(`<strong>Account Status:</strong> ${oldData.isActive ? 'Active' : 'Inactive'} → ${updatedData.isActive ? 'Active' : 'Inactive'}`);
      }
      if (updatedData.password) {
        changes.push(`<strong>Password:</strong> Has been updated`);
      }

      const finalEmail = updatedData.email || oldData.email || to;
      const finalName = updatedData.fullName || oldData.fullName || name;

      const mailOptions = {
        from: `"Ezattain Admin" <${this.configService.get<string>('EMAIL_USER') || 'noreply@ezattain.com'}>`,
        to: finalEmail,
        cc: this.CC_EMAIL,
        subject: 'Account Updated - Ezattain Employee Account',
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Account Updated</title>
          </head>
          <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
            </div>
            <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
              <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">Account Updated</h2>
              <p style="font-size: 16px; color: #555;">Hello <strong>${finalName}</strong>,</p>
              <p style="font-size: 16px; color: #555;">
                Your employee account has been updated. Below are the changes made to your account:
              </p>
              
              ${changes.length > 0 ? `
              <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
                <h3 style="color: #667eea; margin-top: 0; font-size: 18px;">Changes Made:</h3>
                ${changes.map(change => `<p style="margin: 10px 0; color: #555;">${change}</p>`).join('')}
              </div>
              ` : ''}

              ${updatedData.password ? `
              <div style="background-color: #d1ecf1; border: 1px solid #0c5460; border-radius: 8px; padding: 20px; margin: 20px 0;">
                <h3 style="color: #0c5460; margin-top: 0; font-size: 18px;">🔐 Password Updated</h3>
                <p style="margin: 10px 0; color: #0c5460; font-size: 14px;">
                  Your password has been changed. Your new password is:
                </p>
                <div style="background-color: #ffffff; padding: 15px; border-radius: 5px; margin: 10px 0; text-align: center;">
                  <strong style="font-family: monospace; font-size: 18px; letter-spacing: 3px; color: #0c5460;">${updatedData.password}</strong>
                </div>
              </div>
              ` : ''}

              <div style="background-color: #e7f3ff; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #2196F3;">
                <h3 style="color: #2196F3; margin-top: 0; font-size: 18px;">Current Account Information:</h3>
                <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333; width: 140px;">Full Name:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.fullName || 'N/A'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Email:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.email || 'N/A'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Phone:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.phone || 'N/A'}</td>
                  </tr>
                  ${updatedData.department ? `
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Department:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.department}</td>
                  </tr>
                  ` : ''}
                  ${updatedData.sex !== undefined ? `
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Gender:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.sex === 0 ? 'Male' : updatedData.sex === 1 ? 'Female' : 'N/A'}</td>
                  </tr>
                  ` : ''}
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Status:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.status || 'N/A'}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; font-weight: bold; color: #333;">Account Status:</td>
                    <td style="padding: 8px 0; color: #555;">${updatedData.isActive ? 'Active' : 'Inactive'}</td>
                  </tr>
                </table>
              </div>

              <div style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; color: #856404; font-size: 14px;">
                  <strong>ℹ️ Information:</strong> If you did not request these changes, please contact your administrator immediately.
                </p>
              </div>

              <p style="font-size: 16px; color: #555; margin-top: 30px;">
                You can now log in to your Ezattain account using your updated credentials.
              </p>

              <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
              
              <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                This is an automated message from Ezattain. Please do not reply to this email.<br>
                If you did not expect this email, please contact your administrator.
              </p>
            </div>
          </body>
          </html>
        `,
        text: `
          Account Updated - Ezattain Employee Account

          Hello ${finalName},

          Your employee account has been updated. Below are the changes made to your account:

          ${changes.length > 0 ? `Changes Made:\n${changes.map(change => change.replace(/<[^>]*>/g, '')).join('\n')}\n` : 'No changes detected.\n'}

          ${updatedData.password ? `\n🔐 Password Updated:\nYour password has been changed. Your new password is: ${updatedData.password}\n` : ''}

          Current Account Information:
          Full Name: ${updatedData.fullName || 'N/A'}
          Email: ${updatedData.email || 'N/A'}
          Phone: ${updatedData.phone || 'N/A'}
          ${updatedData.department ? `Department: ${updatedData.department}\n` : ''}${updatedData.sex !== undefined ? `Gender: ${updatedData.sex === 0 ? 'Male' : updatedData.sex === 1 ? 'Female' : 'N/A'}\n` : ''}Status: ${updatedData.status || 'N/A'}
          Account Status: ${updatedData.isActive ? 'Active' : 'Inactive'}

          ℹ️ Information: If you did not request these changes, please contact your administrator immediately.

          You can now log in to your Ezattain account using your updated credentials.

          This is an automated message from Ezattain. Please do not reply to this email.
          If you did not expect this email, please contact your administrator.
        `,
      };

      const info = await this.transporter.sendMail(mailOptions);

      this.logger.log(`✅ Employee update notification email sent successfully`);
      this.logger.log(`   To: ${finalEmail}`);
      this.logger.log(`   Message ID: ${info.messageId}`);

      return {
        success: true,
        messageId: info.messageId,
        message: 'Employee update notification email sent successfully',
      };
    } catch (error) {
      this.logger.error(`❌ Error sending employee update notification email: ${error.message}`);

      return {
        success: false,
        error: error.message,
        message: 'Failed to send employee update notification email',
      };
    }
  }

  /**
   * Send general email
   * @param options - Email options {to, subject, html, text, fromEmail?, fromName?}
   */
  async sendEmail(options: { to: string; subject: string; html?: string; text?: string; fromEmail?: string; fromName?: string; cc?: string | string[] }) {
    try {
      if (!this.transporter) {
        this.logger.warn('⚠️ Email transporter not initialized, attempting to reinitialize...');
        this.initializeTransporter();
        if (!this.transporter) {
          throw new Error('Email transporter not initialized. Please check email configuration.');
        }
      }

      const fromEmail = options.fromEmail || this.configService.get<string>('EMAIL_USER') || 'noreply@ezattain.com';
      const fromName = options.fromName || 'Ezattain Admin';

      const mailOptions: any = {
        from: `"${fromName}" <${fromEmail}>`,
        to: options.to,
        cc: options.cc
          ? Array.isArray(options.cc)
            ? [...options.cc, ...this.CC_EMAIL]
            : [options.cc, ...this.CC_EMAIL]
          : this.CC_EMAIL,
        subject: options.subject,
        html: options.html || options.text,
        text: options.text,
      };

      const info = await this.transporter.sendMail(mailOptions);

      return {
        success: true,
        messageId: info.messageId,
        message: 'Email sent successfully',
      };
    } catch (error) {
      this.logger.error(`❌ Error sending email: ${error.message}`);
      return {
        success: false,
        error: error.message,
        message: 'Failed to send email',
      };
    }
  }

  /**
   * Send announcement email
   * @param to - Recipient email address
   * @param subject - Announcement subject
   * @param message - Announcement message
   * @param fromEmail - Optional custom "from" email address
   * @param fromName - Optional custom "from" name
   */
  async sendAnnouncementEmail(to: string, subject: string, message: string, fromEmail?: string, fromName?: string) {
    try {
      // If no credentials, run in demo mode (log to console)
      if (!this.hasCredentials || !this.transporter) {
        this.logger.log('📧 DEMO MODE: Email not sent (credentials not configured)');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log('📬 ANNOUNCEMENT EMAIL');
        this.logger.log('═══════════════════════════════════════════════════════');
        this.logger.log(`To: ${to}`);
        this.logger.log(`Subject: ${subject}`);
        this.logger.log(`Message: ${message}`);
        this.logger.log('═══════════════════════════════════════════════════════');
        return {
          success: true,
          demo: true,
          message: 'Announcement email (demo mode - check console)',
        };
      }

      // Use custom fromEmail/fromName if provided, otherwise use default
      const customFromEmail = fromEmail || this.configService.get<string>('EMAIL_USER') || 'noreply@ezattain.com';
      const customFromName = fromName || 'Ezattain Announcements';

      const mailOptions = {
        from: `"${customFromName}" <${customFromEmail}>`,
        to: to,
        cc: this.CC_EMAIL,
        subject: subject,
        html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>${subject}</title>
          </head>
          <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 28px;">📢 Ezattain Announcement</h1>
            </div>
            <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
              <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">${subject}</h2>
              
              <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea;">
                <p style="font-size: 16px; color: #555; margin: 0; white-space: pre-wrap;">${message}</p>
              </div>

              <div style="background-color: #e7f3ff; border: 1px solid #2196F3; border-radius: 8px; padding: 15px; margin: 20px 0;">
                <p style="margin: 0; color: #0c5460; font-size: 14px;">
                  <strong>ℹ️ Note:</strong> This is an important announcement from Ezattain. Please read it carefully.
                </p>
              </div>

              <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
              
              <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                This is an automated announcement from Ezattain. Please do not reply to this email.<br>
                If you have any questions, please contact your administrator.
              </p>
            </div>
          </body>
          </html>
        `,
        text: `
          ${subject}

          ${message}

          ℹ️ Note: This is an important announcement from Ezattain. Please read it carefully.

          This is an automated announcement from Ezattain. Please do not reply to this email.
          If you have any questions, please contact your administrator.
        `,
      };

      const info = await this.transporter.sendMail(mailOptions);

      this.logger.log(`✅ Announcement email sent successfully`);
      this.logger.log(`   To: ${to}`);
      this.logger.log(`   Subject: ${subject}`);
      this.logger.log(`   Message ID: ${info.messageId}`);

      return {
        success: true,
        messageId: info.messageId,
        message: 'Announcement email sent successfully',
      };
    } catch (error) {
      this.logger.error(`❌ Error sending announcement email: ${error.message}`);

      return {
        success: false,
        error: error.message,
        message: 'Failed to send announcement email',
      };
    }
  }
}
