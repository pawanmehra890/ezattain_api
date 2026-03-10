import { Injectable, UnauthorizedException, BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { AuthUser, AuthUserDocument } from './entities/auth-user.entity';
import { LoginDto } from './dto/login.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { UpdateAdminProfileDto } from './dto/update-admin-profile.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpResetPasswordDto } from './dto/verify-otp-reset-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { EmailService } from '../email/email.service';
import { LoginOtpLog, LoginOtpLogDocument } from './entities/login-otp-log.entity';

interface OtpData {
    otp: string;
    email: string;
    role: string;
    expiresAt: number;
    verified: boolean; // Track if OTP has been verified
}

/** User payload returned by validateUser - same shape as login response user */
interface LoginUserPayload {
    email: string;
    role: string;
    userId: string;
    shelterId?: string;
    employeeId?: string;
    shelterCode?: string;
    shelterName?: string;
    logo?: string;
    profileLogo?: string;
    profilePicture?: string;
}

interface LoginOtpData {
    otp: string;
    email: string;
    role: string;
    expiresAt: number;
    userPayload: LoginUserPayload;
}

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);
    // Store OTPs in memory: key = email_role, value = { otp, email, role, expiresAt }
    private otpStore: Map<string, OtpData> = new Map();
    // Store login OTPs: key = login_email_role, value = { otp, email, role, expiresAt, userPayload }
    private loginOtpStore: Map<string, LoginOtpData> = new Map();
    private readonly OTP_EXPIRY_TIME = 10 * 60 * 1000; // 10 minutes in milliseconds

    constructor(
        @InjectModel(AuthUser.name) private userModel: Model<AuthUserDocument>,
        @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
        @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
        @InjectModel(LoginOtpLog.name) private loginOtpLogModel: Model<LoginOtpLogDocument>,
        private jwtService: JwtService,
        private emailService: EmailService,
    ) {
        // Initialize admin user on service creation
        this.initializeAdmin();
        // Clean up expired OTPs every 5 minutes
        setInterval(() => this.cleanupExpiredOtps(), 5 * 60 * 1000);
        setInterval(() => this.cleanupExpiredLoginOtps(), 5 * 60 * 1000);
    }

    async initializeAdmin() {
        const adminEmail = 'admin@gmail.com';
        const adminPassword = 'password';

        const existingAdmin = await this.userModel.findOne({ email: adminEmail });
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash(adminPassword, 10);
            await this.userModel.create({
                email: adminEmail,
                password: hashedPassword,
                role: 'admin',
                isActive: true,
            });
            console.log('✅ Admin user created: admin@gmail.com / password');
        }
    }


    async validateUser(email: string, password: string): Promise<any> {
        const user = await this.userModel.findOne({ email });
        if (!user) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) {
            throw new UnauthorizedException('Invalid credentials');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Your account is deleted or inactive');
        }

        let shelterId: string | undefined = user.shelterId;
        let employeeId: string | undefined = undefined;
        let shelterCode: string | undefined = undefined;
        let shelter: ShelterDocument | null = null;

        // If shelterId is not in auth user, try to find it from shelter or employee
        if (!shelterId) {
            if (user.role === 'shelter') {
                // Find shelter by email
                shelter = await this.shelterModel.findOne({ email: user.email }).populate('organisationId').exec();
                if (shelter) {
                    shelterId = shelter._id.toString();
                    shelterCode = shelter.code; // Get shelter code
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                }
            } else if (user.role === 'staff') {
                // Find employee by email (exclude soft-deleted)
                const employee = await this.employeeModel.findOne({
                    email: user.email,
                    isDeleted: { $ne: true }
                }).select('shelterId isActive profilePicture').exec();
                if (employee) {
                    // Check if employee is active
                    if (!employee.isActive) {
                        throw new UnauthorizedException('Your account is deleted or inactive');
                    }
                    shelterId = employee.shelterId.toString();
                    employeeId = employee._id.toString(); // Get employee ID
                    // Update auth user with shelterId
                    await this.userModel.findByIdAndUpdate(user._id, { shelterId }).exec();
                    // Get shelter to check if it's active and get shelter code
                    if (shelterId) {
                        shelter = await this.shelterModel.findById(shelterId).populate('organisationId').exec();
                        if (shelter) {
                            shelterCode = shelter.code; // Get shelter code for staff user
                        }
                    }
                } else {
                    throw new UnauthorizedException('Your account is deleted or inactive');
                }
            }
        } else {
            // Get shelter to check if it's active
            shelter = await this.shelterModel.findById(shelterId).populate('organisationId').exec();

            // Get shelter code for both shelter and staff users
            if (shelter) {
                shelterCode = shelter.code;
            }

            if (user.role === 'staff') {
                // If shelterId exists, still get employeeId (exclude soft-deleted)
                const employee = await this.employeeModel.findOne({
                    email: user.email,
                    isDeleted: { $ne: true }
                }).select('isActive profilePicture').exec();
                if (employee) {
                    // Check if employee is active
                    if (!employee.isActive) {
                        throw new UnauthorizedException('Your account is deleted or inactive');
                    }
                    employeeId = employee._id.toString();
                } else {
                    throw new UnauthorizedException('Your account is deleted or inactive');
                }
            }
        }

        // Check if shelter exists and is active / not deleted (for both shelter and staff users)
        if (shelterId && shelter) {
            if (!shelter.isActive || (shelter as any).isDeleted) {
                throw new UnauthorizedException('Your account is deleted or inactive');
            }
        } else if (user.role === 'shelter' || user.role === 'staff') {
            // If shelter user or staff but no shelter found, deny access
            throw new UnauthorizedException('Your account is deleted or inactive');
        }

        // Get employee profile picture if it's a staff user
        let employeeProfilePicture: string | undefined;
        if (user.role === 'staff' && employeeId) {
            try {
                const employee = await this.employeeModel.findById(employeeId).select('profilePicture').lean().exec();
                if (employee) {
                    employeeProfilePicture = employee.profilePicture;
                }
            } catch (error) {
                this.logger.warn(`Failed to fetch employee profile picture: ${error.message}`);
            }
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
            shelterId: shelterId,
            employeeId: employeeId, // Include employeeId for staff users
            shelterCode: shelterCode, // Include shelterCode for shelter and staff users
            shelterName: shelter?.name, // Include shelter name for shelter and staff users
            logo: (shelter?.organisationId as any)?.isActive ? (shelter?.organisationId as any)?.logo : shelter?.logo,
            profileLogo: shelter?.profileLogo, // Include profileLogo for shelter users
            profilePicture: employeeProfilePicture, // Include profilePicture for employee users
        };
    }

    /**
     * Login (step 1): validate email+password, send OTP to user's email.
     * If MFA is disabled for the user, skip OTP and return access_token directly.
     * Use POST /auth/login/verify-otp with email, otp, role to complete login and get access_token.
     */
    async login(loginDto: LoginDto): Promise<{ message: string; email: string; role: string; expiresIn: string; mfaEnabled?: boolean; access_token?: string; user?: any }> {
        const user = await this.validateUser(loginDto.email, loginDto.password);

        // Check if MFA is disabled for this user
        const authUser = await this.userModel.findOne({ email: user.email }).exec();
        const mfaEnabled = authUser?.mfaEnabled !== false; // default true if not set

        if (!mfaEnabled) {
            // Skip OTP — issue JWT directly
            const payload = {
                email: user.email,
                role: user.role,
                userId: user.userId,
                shelterId: user.shelterId,
                employeeId: user.employeeId,
            };
            const access_token = this.jwtService.sign(payload);
            this.logger.log(`MFA disabled — direct login for ${user.email} (${user.role})`);
            return {
                message: 'Login successful (MFA disabled).',
                email: user.email,
                role: user.role,
                expiresIn: '24h',
                mfaEnabled: false,
                access_token,
                user: {
                    email: user.email,
                    role: user.role,
                    shelterId: user.shelterId,
                    shelterCode: user.shelterCode,
                    shelterName: user.shelterName,
                    logo: user.logo,
                    profileLogo: user.profileLogo,
                    profilePicture: user.profilePicture,
                },
            };
        }

        const userPayload: LoginUserPayload = {
            email: user.email,
            role: user.role,
            userId: user.userId,
            shelterId: user.shelterId,
            employeeId: user.employeeId,
            shelterCode: user.shelterCode,
            shelterName: user.shelterName,
            logo: user.logo,
            profileLogo: user.profileLogo,
            profilePicture: user.profilePicture,
        };

        const otp = this.generateOtp();
        const expiresAt = Date.now() + this.OTP_EXPIRY_TIME;
        const otpKey = `login_${user.email}_${user.role}`;

        this.loginOtpStore.set(otpKey, {
            otp,
            email: user.email,
            role: user.role,
            expiresAt,
            userPayload,
        });

        const userName = user.role === 'admin' ? 'Admin' : user.shelterName || user.email;
        await this.emailService.sendEmail({
            to: user.email,
            subject: 'Login OTP - EZAttain',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Login OTP</title>
                </head>
                <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
                        <h1 style="color: #ffffff; margin: 0; font-size: 28px;">EZAttain</h1>
                    </div>
                    <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                        <h2 style="color: #667eea; margin-top: 0;">Login OTP</h2>
                        <p>Hello <strong>${userName}</strong>,</p>
                        <p>Use the following OTP to complete your login:</p>
                        <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 20px 0; text-align: center;">
                            <span style="font-size: 32px; font-weight: bold; color: #667eea; letter-spacing: 8px; font-family: monospace;">${otp}</span>
                        </div>
                        <p style="color: #856404; font-size: 14px;">This OTP expires in 10 minutes. Do not share it with anyone.</p>
                    </div>
                </body>
                </html>
            `,
            text: `Login OTP - EZAttain\n\nHello ${userName},\n\nYour login OTP is: ${otp}\n\nThis OTP expires in 10 minutes. Do not share it with anyone.`,
        });

        this.logger.log(`Login OTP sent to ${user.email} (${user.role})`);
        this.logger.log(`🔐 Login OTP for ${user.email}: ${otp} (expires in 10 minutes)`);

        return {
            message: 'OTP has been sent to your email. Use it to complete login.',
            email: user.email,
            role: user.role,
            expiresIn: '10 minutes',
        };
    }

    /**
     * Step 2 of login with OTP: verify OTP and return same login response (access_token + user).
     * Logs the verified login with same user/session info to login_otp_logs.
     */
    async verifyLoginOtp(verifyOtpDto: VerifyOtpDto): Promise<{ access_token: string; user: any }> {
        let { email, otp, role } = verifyOtpDto;

        // Map DTO role 'employee' to auth role 'staff'
        const authRole = role === 'employee' ? 'staff' : role;

        let otpKey: string | undefined = authRole ? `login_${email}_${authRole}` : undefined;
        let stored = otpKey ? this.loginOtpStore.get(otpKey) : undefined;

        if (!stored) {
            for (const r of ['admin', 'shelter', 'staff']) {
                const k = `login_${email}_${r}`;
                const data = this.loginOtpStore.get(k);
                if (data && data.otp === otp) {
                    stored = data;
                    otpKey = k;
                    break;
                }
            }
        }

        if (!stored) {
            throw new BadRequestException('OTP not found or has expired. Please login again and request a new OTP.');
        }

        if (Date.now() > stored.expiresAt) {
            this.loginOtpStore.delete(otpKey!);
            throw new BadRequestException('OTP has expired. Please login again and request a new OTP.');
        }

        if (stored.otp !== otp) {
            throw new BadRequestException('Invalid OTP. Please check and try again.');
        }

        const userPayload = stored.userPayload;

        // Log OTP-verified login with same info as login response user
        await this.loginOtpLogModel.create({
            email: userPayload.email,
            role: userPayload.role,
            userId: userPayload.userId,
            shelterId: userPayload.shelterId,
            employeeId: userPayload.employeeId,
            shelterCode: userPayload.shelterCode,
            shelterName: userPayload.shelterName,
            logo: userPayload.logo,
            profileLogo: userPayload.profileLogo,
            profilePicture: userPayload.profilePicture,
            verifiedAt: new Date(),
        });

        this.loginOtpStore.delete(otpKey!);
        this.logger.log(`Login OTP verified for ${email} (${userPayload.role})`);

        const payload = {
            email: userPayload.email,
            role: userPayload.role,
            userId: userPayload.userId,
            shelterId: userPayload.shelterId,
            employeeId: userPayload.employeeId,
        };

        return {
            access_token: this.jwtService.sign(payload),
            user: {
                email: userPayload.email,
                role: userPayload.role,
                shelterId: userPayload.shelterId,
                shelterCode: userPayload.shelterCode,
                shelterName: userPayload.shelterName,
                logo: userPayload.logo,
                profileLogo: userPayload.profileLogo,
                profilePicture: userPayload.profilePicture,
            },
        };
    }

    /**
     * Get login OTP verification logs (same info as at login). Admin only.
     */
    async getLoginOtpLogs(limit: number = 50): Promise<any[]> {
        const logs = await this.loginOtpLogModel
            .find()
            .sort({ verifiedAt: -1 })
            .limit(limit)
            .lean()
            .exec();
        return logs;
    }

    // Get admin data (admin only)
    async getAdminData(email: string) {
        const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
        if (!user) {
            throw new UnauthorizedException('Admin user not found');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Admin account is inactive');
        }

        return {
            email: user.email,
            role: user.role,
            userId: user._id.toString(),
            isActive: user.isActive,
            firstName: user.firstName,
            lastName: user.lastName,
            mobileNumber: user.mobileNumber,
            createdAt: (user as any).createdAt,
            updatedAt: (user as any).updatedAt,
        };
    }

    // Update admin personal profile (firstName, lastName, mobileNumber)
    async updateAdminProfile(email: string, dto: UpdateAdminProfileDto) {
        const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
        if (!user) throw new UnauthorizedException('Admin user not found');
        if (dto.firstName !== undefined) user.firstName = dto.firstName;
        if (dto.lastName !== undefined) user.lastName = dto.lastName;
        if (dto.mobileNumber !== undefined) user.mobileNumber = dto.mobileNumber;
        await user.save();
        return {
            message: 'Admin profile updated successfully',
            firstName: user.firstName,
            lastName: user.lastName,
            mobileNumber: user.mobileNumber,
        };
    }

    // Update admin password (admin only)
    async updateAdminPassword(email: string, updatePasswordDto: UpdateAdminPasswordDto) {
        const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
        if (!user) {
            throw new UnauthorizedException('Admin user not found');
        }

        if (!user.isActive) {
            throw new UnauthorizedException('Admin account is inactive');
        }

        // Verify current password
        const isCurrentPasswordValid = await bcrypt.compare(updatePasswordDto.currentPassword, user.password);
        if (!isCurrentPasswordValid) {
            throw new UnauthorizedException('Current password is incorrect');
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(updatePasswordDto.password, 10);

        // Update password
        user.password = hashedPassword;
        await user.save();

        return {
            message: 'Password updated successfully',
            email: user.email,
        };
    }

    /**
     * Get MFA status for the currently authenticated user
     */
    async getMfaStatus(email: string): Promise<{ mfaEnabled: boolean }> {
        const user = await this.userModel.findOne({ email }).exec();
        if (!user) throw new UnauthorizedException('User not found');
        return { mfaEnabled: user.mfaEnabled !== false };
    }

    /**
     * Toggle MFA for the currently authenticated user
     */
    async updateMfaStatus(email: string, mfaEnabled: boolean): Promise<{ mfaEnabled: boolean; message: string }> {
        const user = await this.userModel.findOne({ email }).exec();
        if (!user) throw new UnauthorizedException('User not found');
        user.mfaEnabled = mfaEnabled;
        await user.save();
        this.logger.log(`MFA ${mfaEnabled ? 'enabled' : 'disabled'} for ${email}`);
        return {
            mfaEnabled,
            message: `MFA has been ${mfaEnabled ? 'enabled' : 'disabled'} successfully`,
        };
    }

    /**
     * Generate a 6-digit OTP
     */
    private generateOtp(): string {
        return Math.floor(100000 + Math.random() * 900000).toString();
    }

    /**
     * Clean up expired OTPs from memory
     */
    private cleanupExpiredOtps() {
        const now = Date.now();
        for (const [key, data] of this.otpStore.entries()) {
            if (data.expiresAt < now) {
                this.otpStore.delete(key);
            }
        }
    }

    /**
     * Clean up expired login OTPs from memory
     */
    private cleanupExpiredLoginOtps() {
        const now = Date.now();
        for (const [key, data] of this.loginOtpStore.entries()) {
            if (data.expiresAt < now) {
                this.loginOtpStore.delete(key);
            }
        }
    }

    /**
     * Detect role from auth table by email
     * Maps 'staff' from auth table to 'employee' for DTO
     */
    private async detectRoleFromAuth(email: string): Promise<'admin' | 'shelter' | 'employee'> {
        const authUser = await this.userModel.findOne({ email, isActive: true }).exec();

        if (!authUser) {
            throw new BadRequestException('No active account found with this email address');
        }

        // Map 'staff' from auth table to 'employee' for DTO
        if (authUser.role === 'staff') {
            return 'employee';
        }

        // For 'admin' and 'shelter', return as is
        if (authUser.role === 'admin' || authUser.role === 'shelter') {
            return authUser.role as 'admin' | 'shelter';
        }

        throw new BadRequestException(`Unsupported role: ${authUser.role}`);
    }

    /**
     * Request OTP for password reset
     */
    async requestOtp(requestOtpDto: RequestOtpDto) {
        let { email, role } = requestOtpDto;

        // If role is not provided, detect it from auth table
        if (!role) {
            role = await this.detectRoleFromAuth(email);
        }

        // Verify user exists based on role
        let user: any = null;
        let userName = 'User';

        if (role === 'admin') {
            user = await this.userModel.findOne({ email, role: 'admin' }).exec();
            if (user) {
                userName = 'Admin';
            }
        } else if (role === 'shelter') {
            user = await this.shelterModel.findOne({ email, isDeleted: { $ne: true } }).exec();
            if (user) {
                userName = user.name || 'Shelter';
                // Also check auth user
                const authUser = await this.userModel.findOne({ email, role: 'shelter' }).exec();
                if (!authUser || !authUser.isActive) {
                    throw new BadRequestException('Shelter account is inactive or not found');
                }
            }
        } else if (role === 'employee') {
            user = await this.employeeModel.findOne({
                email,
                isDeleted: { $ne: true }
            }).exec();
            if (user) {
                userName = user.fullName || 'Employee';
                // Check if employee is active
                if (!user.isActive) {
                    throw new BadRequestException('Employee account is inactive');
                }
                // Also check auth user
                const authUser = await this.userModel.findOne({ email, role: 'staff' }).exec();
                if (!authUser || !authUser.isActive) {
                    throw new BadRequestException('Employee account is inactive or not found');
                }
            }
        }

        if (!user) {
            throw new BadRequestException(`No ${role} account found with this email address`);
        }

        // Generate OTP
        const otp = this.generateOtp();
        const expiresAt = Date.now() + this.OTP_EXPIRY_TIME;
        const otpKey = `${email}_${role}`;

        // Store OTP
        this.otpStore.set(otpKey, {
            otp,
            email,
            role,
            expiresAt,
            verified: false,
        });

        // Send OTP via email
        const emailResult = await this.emailService.sendEmail({
            to: email,
            subject: 'Password Reset OTP - Ezattain',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                    <title>Password Reset OTP</title>
                </head>
                <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
                        <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Ezattain</h1>
                    </div>
                    <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                        <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">Password Reset OTP</h2>
                        <p style="font-size: 16px; color: #555;">Hello <strong>${userName}</strong>,</p>
                        <p style="font-size: 16px; color: #555;">
                            You have requested to reset your password. Please use the following OTP to complete the process:
                        </p>
                        
                        <div style="background-color: #f8f9fa; padding: 25px; border-radius: 8px; margin: 30px 0; border-left: 4px solid #667eea; text-align: center;">
                            <div style="font-size: 32px; font-weight: bold; color: #667eea; letter-spacing: 8px; font-family: monospace;">
                                ${otp}
                            </div>
                        </div>

                        <div style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 15px; margin: 20px 0;">
                            <p style="margin: 0; color: #856404; font-size: 14px;">
                                <strong>⚠️ Security Notice:</strong> This OTP will expire in 10 minutes. Do not share this OTP with anyone.
                            </p>
                        </div>

                        <p style="font-size: 16px; color: #555; margin-top: 30px;">
                            If you did not request a password reset, please ignore this email or contact support if you have concerns.
                        </p>

                        <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                        
                        <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                            This is an automated message from Ezattain. Please do not reply to this email.
                        </p>
                    </div>
                </body>
                </html>
            `,
            text: `
                Password Reset OTP - Ezattain

                Hello ${userName},

                You have requested to reset your password. Please use the following OTP to complete the process:

                OTP: ${otp}

                ⚠️ Security Notice: This OTP will expire in 10 minutes. Do not share this OTP with anyone.

                If you did not request a password reset, please ignore this email or contact support if you have concerns.

                This is an automated message from Ezattain. Please do not reply to this email.
            `,
        });

        this.logger.log(`OTP generated and sent to ${email} for ${role} password reset`);
        this.logger.log(`🔐 OTP for ${email}: ${otp} (expires in 10 minutes)`);

        return {
            message: 'OTP has been sent to your email address',
            email: email,
            expiresIn: '10 minutes',
            emailSent: emailResult.success,
        };
    }

    /**
     * Verify OTP (separate from password reset)
     */
    async verifyOtp(verifyOtpDto: VerifyOtpDto) {
        let { email, otp, role } = verifyOtpDto;

        let storedOtpData: OtpData | undefined;
        let otpKey: string;

        // If role is not provided, try to find OTP by checking all possible roles
        if (!role) {
            // First, try to detect role from auth table
            role = await this.detectRoleFromAuth(email);
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);

            // If not found with detected role, try all possible roles
            if (!storedOtpData) {
                const possibleRoles: ('admin' | 'shelter' | 'employee')[] = ['admin', 'shelter', 'employee'];
                for (const possibleRole of possibleRoles) {
                    const possibleKey = `${email}_${possibleRole}`;
                    const possibleOtpData = this.otpStore.get(possibleKey);
                    if (possibleOtpData && possibleOtpData.otp === otp) {
                        storedOtpData = possibleOtpData;
                        role = possibleRole;
                        otpKey = possibleKey;
                        break;
                    }
                }
            }
        } else {
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);
        }

        // Check if OTP exists
        if (!storedOtpData) {
            throw new BadRequestException('OTP not found or has expired. Please request a new OTP.');
        }

        // Check if OTP has expired
        if (Date.now() > storedOtpData.expiresAt) {
            this.otpStore.delete(otpKey);
            throw new BadRequestException('OTP has expired. Please request a new OTP.');
        }

        // Verify OTP
        if (storedOtpData.otp !== otp) {
            throw new BadRequestException('Invalid OTP. Please check and try again.');
        }

        // Verify email and role match
        if (storedOtpData.email !== email || storedOtpData.role !== role) {
            throw new BadRequestException('Email or role mismatch.');
        }

        // Mark OTP as verified
        storedOtpData.verified = true;
        this.otpStore.set(otpKey, storedOtpData);

        this.logger.log(`OTP verified successfully for ${email} (${role})`);

        return {
            message: 'OTP verified successfully',
            email: email,
            role: role,
        };
    }

    /**
     * Reset password after OTP verification
     */
    async resetPassword(resetPasswordDto: ResetPasswordDto) {
        let { email, password, role } = resetPasswordDto;

        let storedOtpData: OtpData | undefined;
        let otpKey: string;

        // If role is not provided, try to find verified OTP by checking all possible roles
        if (!role) {
            // First, try to detect role from auth table
            role = await this.detectRoleFromAuth(email);
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);

            // If not found with detected role, try all possible roles to find verified OTP
            if (!storedOtpData || !storedOtpData.verified) {
                const possibleRoles: ('admin' | 'shelter' | 'employee')[] = ['admin', 'shelter', 'employee'];
                for (const possibleRole of possibleRoles) {
                    const possibleKey = `${email}_${possibleRole}`;
                    const possibleOtpData = this.otpStore.get(possibleKey);
                    if (possibleOtpData && possibleOtpData.verified && possibleOtpData.email === email) {
                        storedOtpData = possibleOtpData;
                        role = possibleRole;
                        otpKey = possibleKey;
                        break;
                    }
                }
            }
        } else {
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);
        }

        // Check if OTP exists
        if (!storedOtpData) {
            throw new BadRequestException('OTP not found or has expired. Please request and verify OTP first.');
        }

        // Check if OTP has expired
        if (Date.now() > storedOtpData.expiresAt) {
            this.otpStore.delete(otpKey);
            throw new BadRequestException('OTP has expired. Please request a new OTP.');
        }

        // Check if OTP has been verified
        if (!storedOtpData.verified) {
            throw new BadRequestException('OTP must be verified first before resetting password. Please verify OTP first.');
        }

        // Verify email and role match
        if (storedOtpData.email !== email || storedOtpData.role !== role) {
            throw new BadRequestException('Email or role mismatch.');
        }

        // Hash the new password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Update password based on role
        if (role === 'admin') {
            const user = await this.userModel.findOne({ email, role: 'admin' }).exec();
            if (!user) {
                throw new BadRequestException('Admin user not found');
            }
            if (!user.isActive) {
                throw new BadRequestException('Admin account is inactive');
            }
            user.password = hashedPassword;
            await user.save();
        } else if (role === 'shelter') {
            const shelter = await this.shelterModel.findOne({ email, isDeleted: { $ne: true } }).exec();
            if (!shelter) {
                throw new BadRequestException('Shelter not found');
            }
            if (!shelter.isActive) {
                throw new BadRequestException('Shelter account is inactive');
            }
            shelter.password = hashedPassword;
            await shelter.save();

            // Also update auth user password if exists
            const authUser = await this.userModel.findOne({ email, role: 'shelter' }).exec();
            if (authUser) {
                authUser.password = hashedPassword;
                await authUser.save();
            }
        } else if (role === 'employee') {
            const employee = await this.employeeModel.findOne({
                email,
                isDeleted: { $ne: true }
            }).exec();
            if (!employee) {
                throw new BadRequestException('Employee not found');
            }
            if (!employee.isActive) {
                throw new BadRequestException('Employee account is inactive');
            }
            employee.password = hashedPassword;
            await employee.save();

            // Also update auth user password if exists
            const authUser = await this.userModel.findOne({ email, role: 'staff' }).exec();
            if (authUser) {
                authUser.password = hashedPassword;
                await authUser.save();
            }
        }

        // Remove OTP from store after successful password reset
        this.otpStore.delete(otpKey);

        this.logger.log(`Password reset successful for ${email} (${role})`);

        // Send password reset confirmation email
        try {
            let userName = email;
            if (role === 'shelter') {
                const shelter = await this.shelterModel.findOne({ email, isDeleted: { $ne: true } }).exec();
                if (shelter) userName = (shelter as any).name || email;
            } else if (role === 'employee') {
                const employee = await this.employeeModel.findOne({ email, isDeleted: { $ne: true } }).exec();
                if (employee) userName = (employee as any).fullName || email;
            }

            await this.emailService.sendEmail({
                to: email,
                subject: 'Your Password Has Been Reset - EZAttain',
                html: `
                    <!DOCTYPE html>
                    <html>
                    <head>
                        <meta charset="utf-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>Password Reset Confirmation</title>
                    </head>
                    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f5f5f5;">
                        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px;">EZAttain</h1>
                        </div>
                        <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 10px 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
                            <h2 style="color: #667eea; margin-top: 0; font-size: 24px;">Password Reset Successful</h2>
                            <p style="font-size: 16px; color: #555;">Hello <strong>${userName}</strong>,</p>
                            <p style="font-size: 16px; color: #555;">
                                Your password has been successfully reset. You can now log in using your new password.
                            </p>

                            <div style="background-color: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 15px; margin: 20px 0;">
                                <p style="margin: 0; color: #856404; font-size: 14px;">
                                    <strong>⚠️ Security Notice:</strong> If you did not request this password reset, please contact your administrator immediately as your account may be compromised.
                                </p>
                            </div>

                            <hr style="border: none; border-top: 1px solid #e0e0e0; margin: 30px 0;">
                            <p style="color: #999; font-size: 12px; text-align: center; margin: 0;">
                                This is an automated message from EZAttain. Please do not reply to this email.
                            </p>
                        </div>
                    </body>
                    </html>
                `,
                text: `Hello ${userName},\n\nYour password has been successfully reset. You can now log in using your new password.\n\nIf you did not request this password reset, please contact your administrator immediately.\n\nThis is an automated message from EZAttain.`,
            });
            this.logger.log(`Password reset confirmation email sent to ${email}`);
        } catch (emailError) {
            this.logger.warn(`Failed to send password reset confirmation email to ${email}: ${emailError.message}`);
        }

        return {
            message: 'Password has been reset successfully',
            email: email,
        };
    }

    /**
     * Verify OTP and reset password (legacy method - kept for backward compatibility)
     */
    async verifyOtpAndResetPassword(verifyOtpDto: VerifyOtpResetPasswordDto) {
        let { email, otp, password, role } = verifyOtpDto;

        // First verify OTP
        await this.verifyOtp({ email, otp, role });

        // Then reset password (no OTP needed, it's already verified)
        return await this.resetPassword({ email, password, role });
    }
}

