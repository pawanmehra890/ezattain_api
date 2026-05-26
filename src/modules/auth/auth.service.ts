import { Injectable, UnauthorizedException, BadRequestException, NotFoundException, ConflictException, Logger, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { AuthUser } from './entities/auth-user.entity';
import { CompanyRegistrationRequest } from './entities/company-registration-request.entity';
import { CreateTeamMemberDto, UpdateTeamMemberDto } from './dto/team-member.dto';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';
import { CompanyRegisterDto } from './dto/company-register.dto';
import { CompanyRegisterVerifyDto } from './dto/company-register-verify.dto';
import { CompanyActivateDto } from './dto/company-activate.dto';
import { UpdateAdminPasswordDto } from './dto/update-admin-password.dto';
import { UpdateAdminProfileDto } from './dto/update-admin-profile.dto';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpResetPasswordDto } from './dto/verify-otp-reset-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Employee } from '../employees/entities/employee.entity';
import { EmailService } from '../email/email.service';
import { SmsService } from '../sms/sms.service';
import { LoginOtpLog } from './entities/login-otp-log.entity';
import { CompanyLoginDto } from './dto/company-login.dto';
import { validateActivationPassword as validateActivationPasswordPolicy } from '../../common/utils/password-policy';

interface OtpData { otp: string; email: string; role: string; expiresAt: number; verified: boolean; }
interface LoginUserPayload { email: string; role: string; userId: string; shelterId?: string; employeeId?: string; shelterCode?: string; shelterName?: string; dhsid?: string; logo?: string; profileLogo?: string; profilePicture?: string; customRole?: string; hasPlan?: boolean; }
interface LoginOtpData { otp: string; email: string; role: string; expiresAt: number; userPayload: LoginUserPayload; }
interface CompanyRegistrationOtpData { otp: string; mobileNumber: string; expiresAt: number; }

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);
    private otpStore: Map<string, OtpData> = new Map();
    private loginOtpStore: Map<string, LoginOtpData> = new Map();
    private companyRegistrationOtpStore: Map<string, CompanyRegistrationOtpData> = new Map();
    private readonly OTP_EXPIRY_TIME = 10 * 60 * 1000;
    private readonly SHORT_OTP_EXPIRY_TIME = 2 * 60 * 1000;

    constructor(
        @InjectRepository(AuthUser) private userRepo: Repository<AuthUser>,
        @InjectRepository(CompanyRegistrationRequest) private companyRegistrationRepo: Repository<CompanyRegistrationRequest>,
        @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
        @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
        @InjectRepository(LoginOtpLog) private loginOtpLogRepo: Repository<LoginOtpLog>,
        private jwtService: JwtService,
        private emailService: EmailService,
        private smsService: SmsService,
        private configService: ConfigService,
    ) {
        this.initializeAdmin();
        setInterval(() => this.cleanupExpiredOtps(), 5 * 60 * 1000);
        setInterval(() => this.cleanupExpiredLoginOtps(), 5 * 60 * 1000);
        setInterval(() => this.cleanupExpiredCompanyRegistrationOtps(), 5 * 60 * 1000);
    }

    async initializeAdmin() {
        const adminEmail = 'ezattain@gmail.com';
        const adminPassword = 'Nature@12345';
        const existing = await this.userRepo.findOne({ where: { email: adminEmail } });
        if (!existing) {
            const hashedPassword = await bcrypt.hash(adminPassword, 10);
            await this.userRepo.save(this.userRepo.create({ email: adminEmail, password: hashedPassword, role: 'admin', isActive: true }));
            console.log('✅ Admin user created: ezattain@gmail.com / Nature@12345');
        }
    }

    async signup(dto: SignupDto): Promise<Omit<AuthUser, 'password'>> {
        if (dto.mobileNumber) dto.mobileNumber = dto.mobileNumber.replace(/-/g, '');
        const existing = await this.userRepo.findOne({ where: { email: dto.email } });
        if (existing) throw new ConflictException(`An account with email "${dto.email}" already exists`);

        const hashedPassword = await bcrypt.hash(dto.password, 10);
        const user = this.userRepo.create({
            email: dto.email,
            password: hashedPassword,
            role: dto.role ?? 'company',
            firstName: dto.firstName,
            lastName: dto.lastName,
            mobileNumber: dto.mobileNumber,
            isActive: true,
            hasPlan: false,
        });

        const saved = await this.userRepo.save(user);
        this.logger.log(`New company account created: ${saved.email}`);
        const { password: _, ...result } = saved;
        return result;
    }

    async validateUser(email: string, password: string): Promise<any> {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('Invalid credentials');
        if (!await bcrypt.compare(password, user.password)) throw new UnauthorizedException('Invalid credentials');
        if (!user.isActive) throw new UnauthorizedException('Your account is deleted or inactive');

        let shelterId: string | undefined = user.shelterId;
        let employeeId: string | undefined;
        let shelterCode: string | undefined;
        let shelter: Shelter | null = null;

        if (!shelterId) {
            if (user.role === 'shelter') {
                shelter = await this.shelterRepo.findOne({ where: { email: user.email } });
                if (shelter) { shelterId = shelter.id; shelterCode = shelter.code; await this.userRepo.save({ ...user, shelterId }); }
            } else if (user.role === 'staff') {
                const employee = await this.employeeRepo.findOne({ where: { email: user.email, isDeleted: false } });
                if (employee) {
                    if (!employee.isActive) throw new UnauthorizedException('Your account is deleted or inactive');
                    shelterId = employee.shelterId; employeeId = employee.id;
                    await this.userRepo.save({ ...user, shelterId });
                    shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
                    if (shelter) shelterCode = shelter.code;
                } else throw new UnauthorizedException('Your account is deleted or inactive');
            }
        } else {
            shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
            if (shelter) shelterCode = shelter.code;
            if (user.role === 'staff') {
                const employee = await this.employeeRepo.findOne({ where: { email: user.email, isDeleted: false } });
                if (employee) { if (!employee.isActive) throw new UnauthorizedException('Your account is deleted or inactive'); employeeId = employee.id; }
                else throw new UnauthorizedException('Your account is deleted or inactive');
            }
        }

        if (shelterId && shelter && (!shelter.isActive || shelter.isDeleted)) throw new UnauthorizedException('Your account is deleted or inactive');
        else if ((user.role === 'shelter' || user.role === 'staff') && !shelter) throw new UnauthorizedException('Your account is deleted or inactive');

        let employeeProfilePicture: string | undefined;
        if (user.role === 'staff' && employeeId) {
            try { const emp = await this.employeeRepo.findOne({ where: { id: employeeId } }); if (emp) employeeProfilePicture = emp.profilePicture; } catch { }
        }

        return { email: user.email, role: user.role, userId: user.id, shelterId, employeeId, shelterCode, shelterName: shelter?.name, dhsid: shelter?.dhsid, logo: shelter?.logo, profileLogo: shelter?.profileLogo, profilePicture: employeeProfilePicture, customRole: user.customRole, hasPlan: user.role === 'company' ? !!user.hasPlan : undefined };
    }

    async login(loginDto: LoginDto) {
        const user = await this.validateUser(loginDto.email, loginDto.password);
        const authUser = await this.userRepo.findOne({ where: { email: user.email } });
        const mfaEnabled = authUser?.mfaEnabled !== false;

        if (!mfaEnabled) {
            const payload = { email: user.email, role: user.role, userId: user.userId, shelterId: user.shelterId, employeeId: user.employeeId, customRole: user.customRole };
            return { message: 'Login successful (MFA disabled).', email: user.email, role: user.role, expiresIn: '24h', mfaEnabled: false, access_token: this.jwtService.sign(payload), user: { email: user.email, role: user.role, shelterId: user.shelterId, shelterCode: user.shelterCode, shelterName: user.shelterName, dhsid: user.dhsid, logo: user.logo, profileLogo: user.profileLogo, profilePicture: user.profilePicture, customRole: user.customRole, hasPlan: user.hasPlan } };
        }

        const otp = this.generateOtp();
        const otpKey = `login_${user.email}_${user.role}`;
        this.loginOtpStore.set(otpKey, { otp, email: user.email, role: user.role, expiresAt: Date.now() + this.OTP_EXPIRY_TIME, userPayload: user });

        const userName = user.role === 'admin' ? 'Admin' : user.shelterName || user.email;
        await this.emailService.sendLoginOtpEmail(user.email, otp, userName);
        this.logger.log(`Login OTP sent to ${user.email} (${user.role}): ${otp}`);
        return { message: 'OTP has been sent to your email. Use it to complete login.', email: user.email, role: user.role, expiresIn: '10 minutes' };
    }

    private normalizePhoneDigits(phone: string): string {
        return phone.replace(/\D/g, '');
    }

    private normalizeCountryCode(countryCode?: string): string {
        const raw = (countryCode || '+1').trim();
        if (!raw) return '+1';
        return raw.startsWith('+') ? raw : `+${raw.replace(/\D/g, '')}`;
    }

    private normalizeLocalPhone(phone?: string, countryCode?: string): string {
        let digits = (phone || '').replace(/\D/g, '');
        const codeDigits = this.normalizeCountryCode(countryCode).replace(/\D/g, '');
        if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
            digits = digits.slice(codeDigits.length);
        }
        return digits;
    }

    private normalizePhoneFields(phone?: string, countryCode?: string): { phone: string; countryCode: string } {
        const normalizedCountryCode = this.normalizeCountryCode(countryCode);
        const normalizedPhone = this.normalizeLocalPhone(phone, normalizedCountryCode);
        return { phone: normalizedPhone, countryCode: normalizedCountryCode };
    }

    private formatFullPhone(phone?: string, countryCode?: string): string {
        const { phone: localPhone, countryCode: code } = this.normalizePhoneFields(phone, countryCode);
        return `${code}${localPhone}`;
    }

    private async findCompanyByMobile(mobileNumber: string, countryCode?: string): Promise<AuthUser | null> {
        const normalized = this.normalizePhoneFields(mobileNumber, countryCode);
        const digits = normalized.phone;
        const code = normalized.countryCode;
        if (!digits) return null;

        const companies = await this.userRepo.find({ where: { role: 'company' } });
        return companies.find((u) => {
            if (!u.mobileNumber) return false;
            const stored = this.normalizePhoneFields(u.mobileNumber, u.countryCode);
            return stored.phone === digits && stored.countryCode === code;
        }) ?? null;
    }

    private buildCompanyLoginPayload(user: AuthUser): LoginUserPayload {
        return {
            email: user.email,
            role: user.role,
            userId: user.id,
            shelterId: user.shelterId,
            customRole: user.customRole,
            hasPlan: !!user.hasPlan,
            profilePicture: user.profilePicture,
        };
    }

    async companyLogin(dto: CompanyLoginDto) {
        let authUser: AuthUser | null = null;

        if (dto.loginMethod === 'email') {
            const email = dto.email?.trim().toLowerCase();
            if (!email) throw new BadRequestException('Email is required');
            authUser = await this.userRepo.findOne({ where: { email, role: 'company' } });
        } else {
            if (!dto.mobileNumber?.trim()) throw new BadRequestException('Mobile number is required');
            const normalized = this.normalizePhoneFields(dto.mobileNumber.trim(), dto.countryCode);
            dto.mobileNumber = normalized.phone;
            dto.countryCode = normalized.countryCode;
            authUser = await this.findCompanyByMobile(dto.mobileNumber, dto.countryCode);
        }

        if (!authUser) throw new UnauthorizedException('Invalid credentials');
        if (!authUser.isActive) throw new UnauthorizedException('Your account is deleted or inactive');
        if (!await bcrypt.compare(dto.password, authUser.password)) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const user = this.buildCompanyLoginPayload(authUser);
        const mfaEnabled = authUser.mfaEnabled !== false;

        if (!mfaEnabled) {
            const payload = { email: user.email, role: user.role, userId: user.userId, shelterId: user.shelterId, customRole: user.customRole };
            return {
                message: 'Login successful (MFA disabled).',
                email: user.email,
                role: user.role,
                channel: dto.loginMethod === 'mobile' ? 'sms' : 'email',
                expiresIn: '24h',
                mfaEnabled: false,
                access_token: this.jwtService.sign(payload),
                user: { email: user.email, role: user.role, shelterId: user.shelterId, customRole: user.customRole, hasPlan: user.hasPlan, profilePicture: user.profilePicture },
            };
        }

        const otp = this.generateOtp();
        const otpKey = `login_${user.email}_company`;
        this.loginOtpStore.set(otpKey, {
            otp,
            email: user.email,
            role: 'company',
            expiresAt: Date.now() + this.SHORT_OTP_EXPIRY_TIME,
            userPayload: user,
        });

        const userName = [authUser.firstName, authUser.lastName].filter(Boolean).join(' ') || user.email;

        if (dto.loginMethod === 'mobile') {
            const smsTo = this.formatFullPhone(authUser.mobileNumber, authUser.countryCode);
            const smsResult = await this.smsService.sendLoginOtp(smsTo, otp);
            if (!smsResult.success) {
                throw new BadRequestException(smsResult.error || 'Failed to send OTP SMS');
            }
            this.logger.log(`Company login OTP sent via SMS to ${smsTo}: ${otp}`);
            return {
                message: 'OTP has been sent to your mobile. Use it to complete login.',
                email: user.email,
                role: 'company',
                channel: 'sms',
                mobileNumber: authUser.mobileNumber,
                countryCode: authUser.countryCode || '+1',
                expiresIn: '2 minutes',
            };
        }

        await this.emailService.sendLoginOtpEmail(user.email, otp, userName, 2);
        this.logger.log(`Company login OTP sent to ${user.email}: ${otp}`);
        return {
            message: 'OTP has been sent to your email. Use it to complete login.',
            email: user.email,
            role: 'company',
            channel: 'email',
            expiresIn: '2 minutes',
        };
    }

    async verifyLoginOtp(verifyOtpDto: VerifyOtpDto) {
        let { email, otp, role } = verifyOtpDto;
        const authRole = role === 'employee' ? 'staff' : role;
        let otpKey = authRole ? `login_${email}_${authRole}` : undefined;
        let stored = otpKey ? this.loginOtpStore.get(otpKey) : undefined;

        if (!stored) {
            for (const r of ['admin', 'shelter', 'staff', 'team_member', 'company']) {
                const k = `login_${email}_${r}`;
                const data = this.loginOtpStore.get(k);
                if (data && data.otp === otp) { stored = data; otpKey = k; break; }
            }
        }
        if (!stored) throw new BadRequestException('OTP not found or has expired. Please login again and request a new OTP.');
        if (Date.now() > stored.expiresAt) { this.loginOtpStore.delete(otpKey!); throw new BadRequestException('OTP has expired. Please login again and request a new OTP.'); }
        if (stored.otp !== otp) throw new BadRequestException('Invalid OTP. Please check and try again.');

        const userPayload = stored.userPayload;
        const log = this.loginOtpLogRepo.create({ otp: stored.otp, email: userPayload.email, role: userPayload.role, userId: userPayload.userId, shelterId: userPayload.shelterId, employeeId: userPayload.employeeId, shelterCode: userPayload.shelterCode, shelterName: userPayload.shelterName, logo: userPayload.logo, profileLogo: userPayload.profileLogo, profilePicture: userPayload.profilePicture, verifiedAt: new Date() });
        await this.loginOtpLogRepo.save(log);
        this.loginOtpStore.delete(otpKey!);
        this.logger.log(`Login OTP verified for ${email} (${userPayload.role})`);

        return { access_token: this.jwtService.sign({ email: userPayload.email, role: userPayload.role, userId: userPayload.userId, shelterId: userPayload.shelterId, employeeId: userPayload.employeeId, customRole: userPayload.customRole }), user: { email: userPayload.email, role: userPayload.role, shelterId: userPayload.shelterId, shelterCode: userPayload.shelterCode, shelterName: userPayload.shelterName, dhsid: userPayload.dhsid, logo: userPayload.logo, profileLogo: userPayload.profileLogo, profilePicture: userPayload.profilePicture, customRole: userPayload.customRole, hasPlan: userPayload.hasPlan } };
    }

    async getLoginOtpLogs(page = 1, limit = 10) {
        const [data, total] = await this.loginOtpLogRepo.findAndCount({
            order: { verifiedAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });
        return { data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
    }

    private async findCompanyRegistrationForUser(user: AuthUser): Promise<CompanyRegistrationRequest | null> {
        let registration = await this.companyRegistrationRepo.findOne({
            where: { authUserId: user.id, status: 'activated' },
        });
        if (registration) return registration;

        registration = await this.companyRegistrationRepo.findOne({
            where: { email: user.email, status: 'activated' },
        });
        if (registration) {
            if (!registration.authUserId) {
                registration.authUserId = user.id;
                await this.companyRegistrationRepo.save(registration);
            }
            return registration;
        }

        registration = await this.companyRegistrationRepo.findOne({
            where: { email: user.email },
            order: { createdAt: 'DESC' },
        });
        if (registration && registration.status !== 'rejected') {
            registration.authUserId = user.id;
            registration.status = 'activated';
            registration.activatedAt = registration.activatedAt ?? new Date();
            await this.companyRegistrationRepo.save(registration);
            return registration;
        }

        return null;
    }

    private async ensureCompanyRegistration(
        user: AuthUser,
        companyName: string,
        companyAddress: string,
    ): Promise<CompanyRegistrationRequest> {
        const existing = await this.findCompanyRegistrationForUser(user);
        if (existing) return existing;

        return this.companyRegistrationRepo.save(this.companyRegistrationRepo.create({
            firstName: user.firstName || 'Company',
            lastName: user.lastName || 'User',
            email: user.email,
            mobileNumber: user.mobileNumber || '',
            countryCode: user.countryCode || '+1',
            companyName,
            companyAddress,
            country: 'United States',
            state: 'N/A',
            city: 'N/A',
            status: 'activated',
            authUserId: user.id,
            activatedAt: new Date(),
        }));
    }

    async getAdminData(email: string) {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('User not found');
        if (!user.isActive) throw new UnauthorizedException('Account is inactive');

        let companyName: string | null = null;
        let companyAddress: string | null = null;
        if (user.role === 'company') {
            const registration = await this.findCompanyRegistrationForUser(user);
            companyName = registration?.companyName ?? null;
            companyAddress = registration?.companyAddress ?? null;
        }

        return {
            email: user.email,
            role: user.role,
            userId: user.id,
            isActive: user.isActive,
            firstName: user.firstName,
            lastName: user.lastName,
            mobileNumber: user.mobileNumber,
            countryCode: user.countryCode || '+1',
            timezone: user.timezone,
            profilePicture: user.profilePicture,
            companyName,
            companyAddress,
            createdAt: (user as any).createdAt,
            updatedAt: (user as any).updatedAt,
        };
    }

    async updateAdminProfile(email: string, dto: UpdateAdminProfileDto) {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('User not found');
        if (dto.firstName !== undefined) user.firstName = dto.firstName;
        if (dto.lastName !== undefined) user.lastName = dto.lastName;
        if (dto.mobileNumber !== undefined || dto.countryCode !== undefined) {
            const normalized = this.normalizePhoneFields(
                dto.mobileNumber ?? user.mobileNumber,
                dto.countryCode ?? user.countryCode,
            );
            user.mobileNumber = normalized.phone;
            user.countryCode = normalized.countryCode;
        }
        if (dto.timezone !== undefined) user.timezone = dto.timezone;
        if (dto.profilePicture !== undefined) user.profilePicture = dto.profilePicture;
        await this.userRepo.save(user);

        let companyName: string | null = null;
        let companyAddress: string | null = null;
        if (user.role === 'company' && (dto.companyName !== undefined || dto.companyAddress !== undefined)) {
            const name = dto.companyName?.trim() ?? '';
            const address = dto.companyAddress?.trim() ?? '';
            if (dto.companyName !== undefined && !name) {
                throw new BadRequestException('Company name is required');
            }
            if (dto.companyAddress !== undefined && !address) {
                throw new BadRequestException('Company address is required');
            }

            let registration = await this.findCompanyRegistrationForUser(user);
            if (!registration) {
                registration = await this.ensureCompanyRegistration(user, name, address);
            } else {
                if (dto.companyName !== undefined) registration.companyName = name;
                if (dto.companyAddress !== undefined) registration.companyAddress = address;
                if (!registration.authUserId) registration.authUserId = user.id;
                await this.companyRegistrationRepo.save(registration);
            }
            companyName = registration.companyName;
            companyAddress = registration.companyAddress;
        } else if (user.role === 'company') {
            const registration = await this.findCompanyRegistrationForUser(user);
            companyName = registration?.companyName ?? null;
            companyAddress = registration?.companyAddress ?? null;
        }

        return {
            message: 'Profile updated successfully',
            firstName: user.firstName,
            lastName: user.lastName,
            mobileNumber: user.mobileNumber,
            countryCode: user.countryCode || '+1',
            timezone: user.timezone,
            profilePicture: user.profilePicture,
            companyName,
            companyAddress,
        };
    }

    async updateAdminPassword(email: string, updatePasswordDto: UpdateAdminPasswordDto) {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('User not found');
        if (!user.isActive) throw new UnauthorizedException('Account is inactive');
        if (!await bcrypt.compare(updatePasswordDto.currentPassword, user.password)) throw new UnauthorizedException('Current password is incorrect');
        user.password = await bcrypt.hash(updatePasswordDto.password, 10);
        await this.userRepo.save(user);
        return { message: 'Password updated successfully', email: user.email };
    }

    async getMfaStatus(email: string) {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('User not found');
        return { mfaEnabled: user.mfaEnabled !== false };
    }

    async updateMfaStatus(email: string, mfaEnabled: boolean) {
        const user = await this.userRepo.findOne({ where: { email } });
        if (!user) throw new UnauthorizedException('User not found');
        user.mfaEnabled = mfaEnabled;
        await this.userRepo.save(user);
        this.logger.log(`MFA ${mfaEnabled ? 'enabled' : 'disabled'} for ${email}`);
        return { mfaEnabled, message: `MFA has been ${mfaEnabled ? 'enabled' : 'disabled'} successfully` };
    }

    private generateOtp(): string { 
        return "123456"; 
        //return Math.floor(100000 + Math.random() * 900000).toString(); 
    }
    private cleanupExpiredOtps() { const now = Date.now(); for (const [key, data] of this.otpStore.entries()) { if (data.expiresAt < now) this.otpStore.delete(key); } }
    private cleanupExpiredLoginOtps() { const now = Date.now(); for (const [key, data] of this.loginOtpStore.entries()) { if (data.expiresAt < now) this.loginOtpStore.delete(key); } }
    private cleanupExpiredCompanyRegistrationOtps() { const now = Date.now(); for (const [key, data] of this.companyRegistrationOtpStore.entries()) { if (data.expiresAt < now) this.companyRegistrationOtpStore.delete(key); } }

    private companyRegistrationOtpKey(mobileNumber: string): string {
        const digits = this.normalizePhoneDigits(mobileNumber);
        return `company_reg_${digits}`;
    }

    private verifyCompanyRegistrationOtp(mobileNumber: string, otp: string): void {
        const key = this.companyRegistrationOtpKey(mobileNumber);
        const stored = this.companyRegistrationOtpStore.get(key);
        if (!stored) {
            throw new BadRequestException('OTP not found or has expired. Please request a new OTP.');
        }
        if (Date.now() > stored.expiresAt) {
            this.companyRegistrationOtpStore.delete(key);
            throw new BadRequestException('OTP has expired. Please request a new OTP.');
        }
        if (stored.otp !== otp) {
            throw new BadRequestException('Invalid OTP. Please check and try again.');
        }
        this.companyRegistrationOtpStore.delete(key);
    }

    private async detectRoleFromAuth(email: string): Promise<'admin' | 'shelter' | 'employee'> {
        const authUser = await this.userRepo.findOne({ where: { email, isActive: true } });
        if (!authUser) throw new BadRequestException('No active account found with this email address');
        if (authUser.role === 'staff') return 'employee';
        if (authUser.role === 'admin' || authUser.role === 'shelter') return authUser.role as any;
        throw new BadRequestException(`Unsupported role: ${authUser.role}`);
    }

    async requestOtp(requestOtpDto: RequestOtpDto) {
        let { email, role } = requestOtpDto;
        if (!role) role = await this.detectRoleFromAuth(email);

        let user: any = null; let userName = 'User';
        if (role === 'admin') {
            user = await this.userRepo.findOne({ where: { email, role: 'admin' } });
            if (user) userName = 'Admin';
        } else if (role === 'shelter') {
            user = await this.shelterRepo.findOne({ where: { email, isDeleted: false } });
            if (user) { userName = user.name || 'Shelter'; const auth = await this.userRepo.findOne({ where: { email, role: 'shelter' } }); if (!auth?.isActive) throw new BadRequestException('Shelter account is inactive or not found'); }
        } else if (role === 'employee') {
            user = await this.employeeRepo.findOne({ where: { email, isDeleted: false } });
            if (user) { userName = user.fullName || 'Employee'; if (!user.isActive) throw new BadRequestException('Employee account is inactive'); const auth = await this.userRepo.findOne({ where: { email, role: 'staff' } }); if (!auth?.isActive) throw new BadRequestException('Employee account is inactive or not found'); }
        }
        if (!user) throw new BadRequestException(`No ${role} account found with this email address`);

        const otp = this.generateOtp();
        const otpKey = `${email}_${role}`;
        this.otpStore.set(otpKey, { otp, email, role, expiresAt: Date.now() + this.OTP_EXPIRY_TIME, verified: false });

        const emailResult = await this.emailService.sendPasswordResetOtpEmail(email, otp, userName);
        this.logger.log(`OTP sent to ${email} for ${role}: ${otp}`);
        return { message: 'OTP has been sent to your email address', email, expiresIn: '10 minutes', emailSent: emailResult.success };
    }

    async verifyOtp(verifyOtpDto: VerifyOtpDto) {
        let { email, otp, role } = verifyOtpDto;
        let otpKey: string; let storedOtpData: OtpData | undefined;

        if (!role) {
            role = await this.detectRoleFromAuth(email);
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);
            if (!storedOtpData) { for (const r of ['admin', 'shelter', 'employee']) { const k = `${email}_${r}`; const d = this.otpStore.get(k); if (d && d.otp === otp) { storedOtpData = d; role = r as any; otpKey = k; break; } } }
        } else { otpKey = `${email}_${role}`; storedOtpData = this.otpStore.get(otpKey); }

        if (!storedOtpData) throw new BadRequestException('OTP not found or has expired. Please request a new OTP.');
        if (Date.now() > storedOtpData.expiresAt) { this.otpStore.delete(otpKey!); throw new BadRequestException('OTP has expired. Please request a new OTP.'); }
        if (storedOtpData.otp !== otp) throw new BadRequestException('Invalid OTP. Please check and try again.');
        if (storedOtpData.email !== email || storedOtpData.role !== role) throw new BadRequestException('Email or role mismatch.');

        storedOtpData.verified = true; this.otpStore.set(otpKey!, storedOtpData);
        this.logger.log(`OTP verified for ${email} (${role})`);
        return { message: 'OTP verified successfully', email, role };
    }

    async resetPassword(resetPasswordDto: ResetPasswordDto) {
        let { email, password, role } = resetPasswordDto;
        let otpKey: string; let storedOtpData: OtpData | undefined;

        if (!role) {
            role = await this.detectRoleFromAuth(email);
            otpKey = `${email}_${role}`;
            storedOtpData = this.otpStore.get(otpKey);
            if (!storedOtpData?.verified) { for (const r of ['admin', 'shelter', 'employee']) { const k = `${email}_${r}`; const d = this.otpStore.get(k); if (d?.verified && d.email === email) { storedOtpData = d; role = r as any; otpKey = k; break; } } }
        } else { otpKey = `${email}_${role}`; storedOtpData = this.otpStore.get(otpKey); }

        if (!storedOtpData) throw new BadRequestException('OTP not found or has expired. Please request and verify OTP first.');
        if (Date.now() > storedOtpData.expiresAt) { this.otpStore.delete(otpKey!); throw new BadRequestException('OTP has expired.'); }
        if (!storedOtpData.verified) throw new BadRequestException('OTP must be verified first before resetting password.');
        if (storedOtpData.email !== email || storedOtpData.role !== role) throw new BadRequestException('Email or role mismatch.');

        const hashed = await bcrypt.hash(password, 10);

        if (role === 'admin') {
            const user = await this.userRepo.findOne({ where: { email, role: 'admin' } });
            if (!user || !user.isActive) throw new BadRequestException('Admin user not found or inactive');
            user.password = hashed; await this.userRepo.save(user);
        } else if (role === 'shelter') {
            const shelter = await this.shelterRepo.findOne({ where: { email, isDeleted: false } });
            if (!shelter || !shelter.isActive) throw new BadRequestException('Shelter not found or inactive');
            shelter.password = hashed; await this.shelterRepo.save(shelter);
            const auth = await this.userRepo.findOne({ where: { email, role: 'shelter' } });
            if (auth) { auth.password = hashed; await this.userRepo.save(auth); }
        } else if (role === 'employee') {
            const employee = await this.employeeRepo.findOne({ where: { email, isDeleted: false } });
            if (!employee || !employee.isActive) throw new BadRequestException('Employee not found or inactive');
            employee.password = hashed; await this.employeeRepo.save(employee);
            const auth = await this.userRepo.findOne({ where: { email, role: 'staff' } });
            if (auth) { auth.password = hashed; await this.userRepo.save(auth); }
        }

        this.otpStore.delete(otpKey!);
        this.logger.log(`Password reset for ${email} (${role})`);

        try {
            let userName = email;
            if (role === 'shelter') { const s = await this.shelterRepo.findOne({ where: { email } }); if (s) userName = s.name || email; }
            else if (role === 'employee') { const emp = await this.employeeRepo.findOne({ where: { email } }); if (emp) userName = emp.fullName || email; }
            await this.emailService.sendPasswordResetConfirmEmail(email, userName);
        } catch (err) { this.logger.warn(`Failed to send reset confirmation: ${err.message}`); }

        return { message: 'Password has been reset successfully', email };
    }

    async verifyOtpAndResetPassword(verifyOtpDto: VerifyOtpResetPasswordDto) {
        await this.verifyOtp({ email: verifyOtpDto.email, otp: verifyOtpDto.otp, role: verifyOtpDto.role });
        return this.resetPassword({ email: verifyOtpDto.email, password: verifyOtpDto.password, role: verifyOtpDto.role });
    }

    // ─── Team Members ──────────────────────────────────────────────────────────

    async createTeamMember(dto: CreateTeamMemberDto): Promise<Omit<AuthUser, 'password'>> {
        if (dto.mobileNumber) dto.mobileNumber = dto.mobileNumber.replace(/-/g, '');
        const existing = await this.userRepo.findOne({ where: { email: dto.email } });
        if (existing) throw new ConflictException(`A user with email "${dto.email}" already exists`);
        const hashed = await bcrypt.hash(dto.password, 10);
        const member = this.userRepo.create({
            email: dto.email,
            password: hashed,
            role: 'team_member',
            firstName: dto.firstName,
            lastName: dto.lastName,
            mobileNumber: dto.mobileNumber,
            customRole: dto.customRole,
            isActive: true,
        });
        const saved = await this.userRepo.save(member);
        const { password: _, ...result } = saved;
        return result;
    }

    async getTeamMembers(): Promise<Omit<AuthUser, 'password'>[]> {
        const members = await this.userRepo.find({
            where: { role: 'team_member' },
            order: { createdAt: 'DESC' },
        });
        return members.map(({ password: _, ...m }) => m);
    }

    async updateTeamMember(id: string, dto: UpdateTeamMemberDto): Promise<Omit<AuthUser, 'password'>> {
        if (dto.mobileNumber) dto.mobileNumber = dto.mobileNumber.replace(/-/g, '');
        const member = await this.userRepo.findOne({ where: { id, role: 'team_member' } });
        if (!member) throw new NotFoundException(`Team member with id "${id}" not found`);
        if (dto.password) {
            member.password = await bcrypt.hash(dto.password, 10);
        }
        if (dto.firstName !== undefined) member.firstName = dto.firstName;
        if (dto.lastName !== undefined) member.lastName = dto.lastName;
        if (dto.mobileNumber !== undefined) member.mobileNumber = dto.mobileNumber;
        if (dto.customRole !== undefined) member.customRole = dto.customRole;
        if (dto.isActive !== undefined) member.isActive = dto.isActive;
        const saved = await this.userRepo.save(member);
        const { password: _, ...result } = saved;
        return result;
    }

    async deleteTeamMember(id: string): Promise<{ message: string }> {
        const member = await this.userRepo.findOne({ where: { id, role: 'team_member' } });
        if (!member) throw new NotFoundException(`Team member with id "${id}" not found`);
        await this.userRepo.remove(member);
        return { message: `Team member deleted successfully` };
    }

    // ─── Company registration (admin-approved signup) ───────────────────────

    private normalizeEmail(email: string): string {
        return email.trim().toLowerCase();
    }

    private mapCompanyRegistration(row: CompanyRegistrationRequest) {
        return {
            id: row.id,
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            mobileNumber: row.mobileNumber,
            countryCode: row.countryCode || '+1',
            companyName: row.companyName,
            companyAddress: row.companyAddress,
            country: row.country,
            state: row.state,
            city: row.city,
            status: row.status,
            createdAt: row.createdAt,
            approvedAt: row.approvedAt,
            activatedAt: row.activatedAt,
        };
    }

    private async assertEmailAvailableForCompanyRegistration(email: string, excludeRequestId?: string) {
        const normalized = this.normalizeEmail(email);
        const existingUser = await this.userRepo.findOne({ where: { email: normalized } });
        if (existingUser) {
            throw new ConflictException(`An account with email "${email}" already exists`);
        }

        const qb = this.companyRegistrationRepo.createQueryBuilder('r')
            .where('LOWER(r.email) = :email', { email: normalized })
            .andWhere('r.status IN (:...statuses)', { statuses: ['pending', 'approved'] });
        if (excludeRequestId) {
            qb.andWhere('r.id != :excludeRequestId', { excludeRequestId });
        }
        const existingRequest = await qb.getOne();
        if (existingRequest) {
            throw new ConflictException('A registration request for this email is already pending or awaiting activation');
        }
    }

    async sendCompanyRegistrationOtp(dto: CompanyRegisterDto) {
        const normalized = this.normalizePhoneFields(dto.mobileNumber, dto.countryCode);
        dto.mobileNumber = normalized.phone;
        dto.countryCode = normalized.countryCode;
        const email = this.normalizeEmail(dto.email);
        await this.assertEmailAvailableForCompanyRegistration(email);

        const mobileNumber = dto.mobileNumber.trim();
        const otp = this.generateOtp();
        const key = this.companyRegistrationOtpKey(mobileNumber);

        this.companyRegistrationOtpStore.set(key, {
            otp,
            mobileNumber,
            expiresAt: Date.now() + this.SHORT_OTP_EXPIRY_TIME,
        });

        const smsTo = this.formatFullPhone(dto.mobileNumber, dto.countryCode);
        const smsResult = await this.smsService.sendLoginOtp(smsTo, otp);
        if (!smsResult.success) {
            this.companyRegistrationOtpStore.delete(key);
            throw new BadRequestException(smsResult.error || 'Failed to send OTP SMS');
        }

        this.logger.log(`Company registration OTP sent to ${smsTo}: ${otp}`);
        return {
            message: 'OTP has been sent to your mobile number. Enter it to complete registration.',
            mobileNumber,
            countryCode: dto.countryCode,
            expiresIn: '2 minutes',
        };
    }

    async registerCompanyRequest(dto: CompanyRegisterVerifyDto) {
        const normalized = this.normalizePhoneFields(dto.mobileNumber, dto.countryCode);
        dto.mobileNumber = normalized.phone;
        dto.countryCode = normalized.countryCode;
        const email = this.normalizeEmail(dto.email);
        await this.assertEmailAvailableForCompanyRegistration(email);

        this.verifyCompanyRegistrationOtp(dto.mobileNumber.trim(), dto.otp);

        const saved = await this.companyRegistrationRepo.save(this.companyRegistrationRepo.create({
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            email,
            mobileNumber: dto.mobileNumber.trim(),
            countryCode: dto.countryCode,
            companyName: dto.companyName.trim(),
            companyAddress: dto.companyAddress.trim(),
            country: dto.country.trim(),
            state: dto.state.trim(),
            city: dto.city.trim(),
            status: 'pending',
        }));

        this.logger.log(`Company registration request submitted: ${saved.email}`);
        return {
            message: 'Registration submitted successfully. An admin will review your request.',
            request: this.mapCompanyRegistration(saved),
        };
    }

    async getCompanyRegistrationRequests() {
        const rows = await this.companyRegistrationRepo.find({ order: { createdAt: 'DESC' } });
        return { data: rows.map((r) => this.mapCompanyRegistration(r)), total: rows.length };
    }

    /** Activated company accounts (auth_users role=company) for admin dashboard. */
    async getRegisteredCompanies(page = 1, limit = 20) {
        const safePage = Math.max(1, page);
        const safeLimit = Math.min(Math.max(1, limit), 100);

        const [users, total] = await this.userRepo.findAndCount({
            where: { role: 'company' },
            order: { createdAt: 'DESC' },
            skip: (safePage - 1) * safeLimit,
            take: safeLimit,
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                mobileNumber: true,
                isActive: true,
                hasPlan: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        const userIds = users.map((u) => u.id);
        const registrations = userIds.length
            ? await this.companyRegistrationRepo.find({
                where: { authUserId: In(userIds), status: 'activated' },
            })
            : [];
        const regByUserId = new Map(
            registrations.filter((r) => r.authUserId).map((r) => [r.authUserId as string, r]),
        );

        const facilityCountRows = userIds.length
            ? await this.shelterRepo.createQueryBuilder('s')
                .select('s.companyId', 'companyId')
                .addSelect('COUNT(*)', 'count')
                .where('s.companyId IN (:...userIds)', { userIds })
                .andWhere('s.isDeleted = :isDeleted', { isDeleted: false })
                .groupBy('s.companyId')
                .getRawMany<{ companyId: string; count: string }>()
            : [];
        const facilityCountByCompany = new Map(
            facilityCountRows.map((row) => [row.companyId, parseInt(row.count, 10) || 0]),
        );

        const data = users.map((u) => {
            const reg = regByUserId.get(u.id);
            return {
                id: u.id,
                email: u.email,
                firstName: u.firstName,
                lastName: u.lastName,
                mobileNumber: u.mobileNumber,
                isActive: u.isActive,
                hasPlan: u.hasPlan,
                companyName: reg?.companyName ?? null,
                companyAddress: reg?.companyAddress ?? null,
                country: reg?.country ?? null,
                state: reg?.state ?? null,
                city: reg?.city ?? null,
                activatedAt: reg?.activatedAt ?? null,
                createdAt: u.createdAt,
                updatedAt: u.updatedAt,
                facilityCount: facilityCountByCompany.get(u.id) ?? 0,
            };
        });

        return {
            data,
            total,
            pagination: {
                page: safePage,
                limit: safeLimit,
                totalPages: Math.ceil(total / safeLimit) || 1,
            },
        };
    }

    async getCompanyRegistrationRequest(id: string) {
        const row = await this.companyRegistrationRepo.findOne({ where: { id } });
        if (!row) throw new NotFoundException('Registration request not found');
        return { data: this.mapCompanyRegistration(row) };
    }

    async approveCompanyRegistration(id: string, adminUserId: string) {
        const row = await this.companyRegistrationRepo.findOne({ where: { id } });
        if (!row) throw new NotFoundException('Registration request not found');
        if (row.status === 'activated') {
            throw new BadRequestException('This company registration is already activated');
        }
        if (row.status === 'rejected') {
            throw new BadRequestException('This registration request was rejected');
        }

        await this.assertEmailAvailableForCompanyRegistration(row.email, row.id);

        const token = randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        row.status = 'approved';
        row.approvedAt = new Date();
        row.approvedBy = adminUserId;
        row.activationToken = token;
        row.activationTokenExpiresAt = expiresAt;

        const saved = await this.companyRegistrationRepo.save(row);
        const frontendUrl = (this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000').replace(/\/$/, '');
        const activationUrl = `${frontendUrl}/signup/activate?token=${token}`;
        const userName = `${saved.firstName} ${saved.lastName}`.trim();

        await this.emailService.sendCompanyActivationEmail(saved.email, userName, saved.companyName, activationUrl);

        return {
            message: 'Company approved. Activation email sent.',
            data: this.mapCompanyRegistration(saved),
        };
    }

    async getCompanyActivationDetails(token: string) {
        const row = await this.findValidActivationRequest(token);
        return {
            firstName: row.firstName,
            lastName: row.lastName,
            email: row.email,
            mobileNumber: row.mobileNumber,
            countryCode: row.countryCode || '+1',
            companyName: row.companyName,
            companyAddress: row.companyAddress,
            country: row.country,
            state: row.state,
            city: row.city,
        };
    }

    async activateCompanyAccount(token: string, dto: CompanyActivateDto) {
        const row = await this.findValidActivationRequest(token);
        await this.assertEmailAvailableForCompanyRegistration(row.email, row.id);

        const passwordError = validateActivationPasswordPolicy(dto.password);
        if (passwordError) throw new BadRequestException(passwordError);

        const hashedPassword = await bcrypt.hash(dto.password, 10);
        const user = await this.userRepo.save(this.userRepo.create({
            email: row.email,
            password: hashedPassword,
            role: 'company',
            firstName: row.firstName,
            lastName: row.lastName,
            mobileNumber: row.mobileNumber,
            countryCode: row.countryCode || '+1',
            isActive: true,
            hasPlan: false,
        }));

        row.status = 'activated';
        row.activatedAt = new Date();
        row.authUserId = user.id;
        row.activationToken = undefined;
        row.activationTokenExpiresAt = undefined;
        await this.companyRegistrationRepo.save(row);

        const { password: _, ...result } = user;
        return {
            message: 'Account activated successfully. You can now log in.',
            user: result,
        };
    }

    private async findValidActivationRequest(token: string): Promise<CompanyRegistrationRequest> {
        if (!token?.trim()) throw new BadRequestException('Activation token is required');
        const row = await this.companyRegistrationRepo.findOne({ where: { activationToken: token.trim() } });
        if (!row) throw new NotFoundException('Invalid or expired activation link');
        if (row.status !== 'approved') {
            throw new BadRequestException('This activation link is no longer valid');
        }
        if (row.activationTokenExpiresAt && row.activationTokenExpiresAt.getTime() < Date.now()) {
            throw new BadRequestException('This activation link has expired. Please contact support.');
        }
        return row;
    }
}
