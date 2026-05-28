import { Injectable, Logger, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { EmployeeInvitation } from './entities/employee-invitation.entity';
import { CreateEmployeeInvitationDto } from './dto/create-employee-invitation.dto';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { SmsService } from '../sms/sms.service';
import { EmailService } from '../email/email.service';
import { ConfigService } from '@nestjs/config';
import { Employee } from '../employees/entities/employee.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { EmployeeFacility } from '../employees/entities/employee-facility.entity';
import { VerifyEmployeeInvitationDto } from './dto/verify-employee-invitation.dto';
import { RejectEmployeeInvitationDto } from './dto/reject-employee-invitation.dto';
import { Role } from '../roles/entities/role.entity';

interface EmployeeOtpEntry {
  otp: string;
  expiresAt: number;
}

@Injectable()
export class EmployeeInvitationsService {
  private readonly logger = new Logger(EmployeeInvitationsService.name);
  private readonly otpStore = new Map<string, EmployeeOtpEntry>();
  private readonly OTP_EXPIRY_MS = 2 * 60 * 1000; // 2 minutes

  constructor(
    @InjectRepository(EmployeeInvitation)
    private readonly invitationRepo: Repository<EmployeeInvitation>,
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(AuthUser)
    private readonly authUserRepo: Repository<AuthUser>,
    @InjectRepository(EmployeeFacility)
    private readonly employeeFacilityRepo: Repository<EmployeeFacility>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    private readonly smsService: SmsService,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) { }

  private generateOtp(): string {
    // Return standard '123456' to remain consistent with other OTP flows in this codebase
    return '123456';
  }

  async verifyToken(token: string) {
    const invitation = await this.invitationRepo.findOne({ where: { token } });
    if (!invitation) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    // Allow verification if invitation is still pending (OTP sent) or already in otp_sent state
    if (invitation.status !== 'pending' && invitation.status !== 'otp_sent') {
      throw new BadRequestException(`Cannot verify OTP – invitation status is ${invitation.status}`);
    }
    return {
      id: invitation.id,
      firstName: invitation.firstName,
      lastName: invitation.lastName,
      invitedEmail: invitation.invitedEmail,
      mobile: invitation.mobile,
      countryCode: invitation.countryCode,
      country: invitation.country,
      state: invitation.state,
      city: invitation.city,
      address: invitation.address,
      zipcode: invitation.zipcode,
      shelterId: invitation.shelterId,
      companyId: invitation.companyId,
      status: invitation.status,
    };
  }

  async submitVerification(dto: SubmitVerificationDto) {
    const invitation = await this.invitationRepo.findOne({ where: { token: dto.token } });
    if (!invitation) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    // 24‑hour validity check
    const now = new Date();
    const ageMs = now.getTime() - invitation.createdAt.getTime();
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    if (ageMs > ONE_DAY_MS) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    // Allow only when invitation is still pending (no OTP sent yet or still pending)
    if (invitation.status !== 'pending') {
      throw new BadRequestException(`This invitation has already been ${invitation.status}`);
    }

    // Check if email already registered as Employee or AuthUser
    const dupEmail = await this.employeeRepo.findOne({
      where: { email: invitation.invitedEmail, shelterId: invitation.shelterId },
    });
    if (dupEmail) {
      throw new ConflictException(`Employee with email ${invitation.invitedEmail} already exists in this shelter`);
    }

    const existingAuthUser = await this.authUserRepo.findOne({
      where: { email: invitation.invitedEmail },
    });
    if (existingAuthUser) {
      throw new ConflictException(`User with email ${invitation.invitedEmail} already exists`);
    }

    // Save submitted details to invitation (hashed password)
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    invitation.firstName = dto.firstName;
    invitation.lastName = dto.lastName;
    invitation.mobile = dto.mobile;
    invitation.countryCode = dto.countryCode || '+1';
    invitation.address = dto.address;
    invitation.country = dto.country;
    invitation.state = dto.state;
    invitation.city = dto.city;
    invitation.zipcode = dto.zipcode;
    invitation.password = hashedPassword;

    // Do NOT change invitation status here; it stays 'pending' until OTP verification
    await this.invitationRepo.save(invitation);

    // Generate and send OTP
    const otp = this.generateOtp();
    this.otpStore.set(dto.token, {
      otp,
      expiresAt: Date.now() + this.OTP_EXPIRY_MS,
    });

    // Mark invitation as otp_sent before attempting SMS delivery
    invitation.status = 'otp_sent';
    await this.invitationRepo.save(invitation);

    // Try to send OTP via SMS (non‑blocking on failure)
    const fullPhone = `${invitation.countryCode}${invitation.mobile}`.trim();
    const smsResult = await this.smsService.sendLoginOtp(fullPhone, otp);
    if (!smsResult.success) {
      this.logger.warn(`Failed to send OTP SMS to ${fullPhone}: ${smsResult.error}`);
      // Still keep the OTP stored so the client can verify it
    }

    this.logger.log(`Employee invitation OTP sent to ${fullPhone}: ${otp}`);
    return {
      statusCode: 200,
      message: 'Success',
      data: {
        message: 'OTP has been sent to your mobile number.',
        expiresIn: '2 minutes',
        otp,
      },
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const stored = this.otpStore.get(dto.token);
    if (!stored) {
      throw new BadRequestException('OTP not found or has expired. Please submit the form again.');
    }
    if (Date.now() > stored.expiresAt) {
      this.otpStore.delete(dto.token);
      throw new BadRequestException('OTP has expired. Please submit the form again.');
    }
    if (stored.otp !== dto.otp) {
      throw new BadRequestException('Invalid OTP. Please check and try again.');
    }

    const invitation = await this.invitationRepo.findOne({ where: { token: dto.token } });
    if (!invitation) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    // Allow verification only if OTP has been sent
    if (invitation.status !== 'otp_sent') {
      throw new BadRequestException(`OTP has not been sent or invitation status is ${invitation.status}`);
    }


    // Success! Update invitation status to 'submitted'
    invitation.mobileVerified = true;
    invitation.status = 'submitted';
    await this.invitationRepo.save(invitation);

    // Resolve shelterId using shelterId or facilityId
    const shelterIdToUse = invitation.shelterId || invitation.facilityId || undefined;

    // Create Employee in DB
    // Build employee data, only include shelterId if present (DB column is NOT NULL)
    const employeeData: any = {
      fullName: `${invitation.firstName} ${invitation.lastName}`.trim(),
      email: invitation.invitedEmail,
      phone: invitation.mobile,
      countryCode: invitation.countryCode || '+1',
      mobileNumber: invitation.mobile,
      mobileCountryCode: invitation.countryCode || '+1',
      companyId: invitation.companyId || undefined,
      status: 'active',
      password: invitation.password,
      role: invitation.role || 'staff',
      isActive: true,
    };
    if (shelterIdToUse) {
      employeeData.shelterId = shelterIdToUse;
    }
    // shelterId optional; if missing, not set
    // Explicitly save employee with correct typing
    const employee: Employee = await this.employeeRepo.save(employeeData as Employee);

    // Create AuthUser in DB so they can authenticate
    // Build auth user data – shelterId is optional
    const authUserData: any = {
      email: invitation.invitedEmail,
      password: invitation.password, // already hashed
      role: invitation.role || 'staff',
      isActive: true,
    };
    // Attach shelterId only if it exists; otherwise proceed without it
    if (shelterIdToUse) {
      authUserData.shelterId = shelterIdToUse;
    }
    const authUser = await this.authUserRepo.save(this.authUserRepo.create(authUserData));

    this.otpStore.delete(dto.token);
    this.logger.log(
      `Employee verification successful for ${invitation.invitedEmail}. Employee ID: ${employee.id}`,
    );

    return {
      message: 'Your verification has been completed successfully.',
      employee: {
        id: employee.id,
        fullName: employee.fullName,
        email: employee.email,
      },
    };
  }

  async findAll(scope: { companyId?: string; shelterId?: string; role?: string }) {
    const qb = this.invitationRepo.createQueryBuilder('inv');

    // If the requesting user is a shelter or company admin, filter by their scope
    if (scope.role !== 'admin') {
      if (scope.shelterId) {
        qb.andWhere('inv.shelterId = :shelterId', { shelterId: scope.shelterId });
      } else if (scope.companyId) {
        qb.andWhere('inv.companyId = :companyId', { companyId: scope.companyId });
      }
    }

    qb.orderBy('inv.createdAt', 'DESC');
    const data = await qb.getMany();
    return { data };
  }

  async inviteEmployee(dto: CreateEmployeeInvitationDto, reqUser: any) {
    const { invitedEmail, firstName, lastName, shelterId, role, facilityId } = dto;

    // Allow invitation without a shelterId; use shelterId, facilityId, or request user shelterId if available, otherwise null
    const finalShelterId = shelterId || facilityId || reqUser?.shelterId || null;
    const finalCompanyId = reqUser?.companyId;

    // Check for existing employee, optionally scoped by shelterId
    const employeeWhere: any = { email: invitedEmail, isDeleted: false };
    if (finalShelterId) {
      employeeWhere.shelterId = finalShelterId;
    }
    const existingEmployee = await this.employeeRepo.findOne({ where: employeeWhere });
    if (existingEmployee) {
      throw new ConflictException(`An employee with email ${invitedEmail} already exists${finalShelterId ? ' in this shelter' : ''}.`);
    }

    // Check for existing pending invitation, optionally scoped by shelterId
    const invitationWhere: any = { invitedEmail, status: 'pending' };
    if (finalShelterId) {
      invitationWhere.shelterId = finalShelterId;
    }
    const existingInvitation = await this.invitationRepo.findOne({ where: invitationWhere });
    if (existingInvitation) {
      throw new ConflictException(`A pending invitation has already been sent to ${invitedEmail}.`);
    }

    const token = randomBytes(16).toString('hex');

    const newInvitation = this.invitationRepo.create({
      invitedEmail,
      firstName,
      lastName,
      shelterId: finalShelterId,
      companyId: finalCompanyId,
      role: role || 'staff',
      facilityId: facilityId || undefined,
      token,
      status: 'pending',
    });

    const saved = await this.invitationRepo.save(newInvitation);

    const frontendUrl = (this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000').replace(/\/$/, '');
    const invitationLink = `${frontendUrl}/employee/verify?token=${token}`;

    const userName = `${firstName || ''} ${lastName || ''}`.trim() || 'Employee';
    const emailHtml = `
      <div style="font-family: 'Inter', sans-serif; background-color: #f3f4f6; padding: 40px; text-align: center;">
        <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
          <h2 style="color: #ff2d78; margin-bottom: 24px;">Welcome to EZAttain!</h2>
          <p style="font-size: 16px; color: #374151; line-height: 1.5; margin-bottom: 32px;">
            Hello ${userName},<br/><br/>
            You have been invited to join EZAttain as an employee. To complete your account setup and self-verify your details, please click the button below:
          </p>
          <a href="${invitationLink}" style="display: inline-block; background-color: #ff2d78; color: #ffffff; font-weight: bold; text-decoration: none; padding: 12px 28px; border-radius: 8px; font-size: 16px; box-shadow: 0 4px 6px rgba(255, 45, 120, 0.2);">
            Verify & Activate Account
          </a>
          <p style="font-size: 14px; color: #6b7280; margin-top: 32px;">
            If the button above does not work, copy and paste this link in your browser:<br/>
            <a href="${invitationLink}" style="color: #ff2d78;">${invitationLink}</a>
          </p>
        </div>
      </div>
    `;

    try {
      await this.emailService.sendEmail({
        to: invitedEmail,
        subject: 'You have been invited to join EZAttain!',
        html: emailHtml,
      });
    } catch (err) {
      this.logger.error(`Error sending invitation email: ${err.message}`);
    }

    return {
      message: 'Employee invitation sent successfully.',
      data: {
        id: saved.id,
        invitedEmail: saved.invitedEmail,
        token: saved.token,
        status: saved.status,
        invitationLink,
      },
    };
  }

  async remove(id: string, reqUser: any) {
    const invitation = await this.invitationRepo.findOne({ where: { id } });
    if (!invitation) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    // Role and scope validation
    if (reqUser?.role !== 'admin') {
      if (reqUser?.shelterId && invitation.shelterId !== reqUser.shelterId) {
        throw new BadRequestException('You are not authorized to delete this invitation.');
      } else if (reqUser?.companyId && invitation.companyId !== reqUser.companyId) {
        throw new BadRequestException('You are not authorized to delete this invitation.');
      }
    }

    // Delete associated pre-created Employee and AuthUser records if they exist
    const employee = await this.employeeRepo.findOne({
      where: { email: invitation.invitedEmail },
    });
    if (employee) {
      await this.employeeFacilityRepo.delete({ employeId: employee.id });
      await this.employeeRepo.remove(employee);
    }

    const authUser = await this.authUserRepo.findOne({
      where: { email: invitation.invitedEmail },
    });
    if (authUser) {
      await this.authUserRepo.remove(authUser);
    }

    await this.invitationRepo.remove(invitation);
    return {
      message: 'Employee invitation cancelled successfully.',
    };
  }

  async verifyEmployeeInvitation(id: string, dto: VerifyEmployeeInvitationDto) {
    const invitation = await this.invitationRepo.findOne({ where: { id } });
    if (!invitation) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    if (invitation.status === 'rejected') {
      throw new BadRequestException('Cannot verify a rejected employee invitation.');
    }

    // Update invitation details
    invitation.status = 'verified';
    invitation.role = dto.role;
    invitation.rejectionReason = undefined;
    await this.invitationRepo.save(invitation);

    // Resolve standard vs custom roles
    let finalRole = dto.role;
    let finalCustomRole: string | undefined = undefined;

    const isUuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(dto.role);
    if (isUuid) {
      const roleEntity = await this.roleRepo.findOne({ where: { id: dto.role } });
      if (roleEntity) {
        finalCustomRole = roleEntity.name;
        finalRole = 'staff';
      } else {
        finalRole = 'staff';
      }
    }

    // Find or create associated Employee record
    let employee = await this.employeeRepo.findOne({
      where: { email: invitation.invitedEmail },
    });

    if (!employee) {
      const employeeData: any = {
        fullName: `${invitation.firstName || ''} ${invitation.lastName || ''}`.trim() || 'Employee',
        email: invitation.invitedEmail,
        phone: invitation.mobile || '',
        countryCode: invitation.countryCode || '+1',
        mobileNumber: invitation.mobile || '',
        mobileCountryCode: invitation.countryCode || '+1',
        companyId: invitation.companyId || undefined,
        shelterId: invitation.shelterId || invitation.facilityId || undefined,
        status: 'active',
        password: invitation.password || '',
        role: finalRole,
        customRole: finalCustomRole || undefined,
        isActive: true,
      };
      employee = (await this.employeeRepo.save(this.employeeRepo.create(employeeData))) as unknown as Employee;
    } else {
      employee.role = finalRole;
      employee.customRole = finalCustomRole || undefined;
      employee.status = 'active';
      employee.isActive = true;
      await this.employeeRepo.save(employee);
    }

    // Find or create associated AuthUser record
    let authUser = await this.authUserRepo.findOne({
      where: { email: invitation.invitedEmail },
    });

    if (!authUser) {
      const authUserData: any = {
        email: invitation.invitedEmail,
        password: invitation.password || '',
        role: finalRole,
        customRole: finalCustomRole || undefined,
        isActive: true,
        shelterId: invitation.shelterId || invitation.facilityId || undefined,
      };
      authUser = (await this.authUserRepo.save(this.authUserRepo.create(authUserData))) as unknown as AuthUser;
    } else {
      authUser.role = finalRole;
      authUser.customRole = finalCustomRole || undefined;
      authUser.isActive = true;
      await this.authUserRepo.save(authUser);
    }

    // Create facility mappings
    await this.employeeFacilityRepo.delete({ employeId: employee!.id });

    if (dto.facilityIds && dto.facilityIds.length > 0) {
      const mappings = dto.facilityIds.map(facilityId => 
        this.employeeFacilityRepo.create({
          employeId: employee!.id,
          facilityId: facilityId,
        })
      );
      await this.employeeFacilityRepo.save(mappings);
    }

    this.logger.log(`Employee invitation verified successfully for ID ${id}. Assigned role: ${dto.role}, facilities: ${dto.facilityIds.join(', ')}`);

    return {
      statusCode: 200,
      message: 'Success',
    };
  }

  async rejectEmployeeInvitation(id: string, dto: RejectEmployeeInvitationDto) {
    const invitation = await this.invitationRepo.findOne({ where: { id } });
    if (!invitation) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    // Update invitation details
    invitation.status = 'rejected';
    if (dto.rejectionReason) {
      invitation.rejectionReason = dto.rejectionReason;
    }
    await this.invitationRepo.save(invitation);

    // Delete associated pre-created Employee and AuthUser records to clean up
    const employee = await this.employeeRepo.findOne({
      where: { email: invitation.invitedEmail },
    });
    if (employee) {
      await this.employeeFacilityRepo.delete({ employeId: employee.id });
      await this.employeeRepo.remove(employee);
    }

    const authUser = await this.authUserRepo.findOne({
      where: { email: invitation.invitedEmail },
    });
    if (authUser) {
      await this.authUserRepo.remove(authUser);
    }

    this.logger.log(`Employee invitation rejected successfully for ID ${id}. Reason: ${dto.rejectionReason || 'None'}`);

    return {
      statusCode: 200,
      message: 'Success',
    };
  }

  async getInvitationByToken(token: string) {
    const invitation = await this.invitationRepo.findOne({ where: { token } });
    if (!invitation) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    return {
      id: invitation.id,
      firstName: invitation.firstName,
      lastName: invitation.lastName,
      invitedEmail: invitation.invitedEmail,
      mobile: invitation.mobile,
      countryCode: invitation.countryCode,
      country: invitation.country,
      state: invitation.state,
      city: invitation.city,
      address: invitation.address,
      zipcode: invitation.zipcode,
      shelterId: invitation.shelterId,
      companyId: invitation.companyId,
      status: invitation.status,
      role: invitation.role,
      facilityId: invitation.facilityId,
      rejectionReason: invitation.rejectionReason,
    };
  }
}
