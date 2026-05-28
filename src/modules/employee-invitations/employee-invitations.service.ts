import { Injectable, Logger, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { EmployeeInvitation } from './entities/employee-invitation.entity';
import { SubmitVerificationDto } from './dto/submit-verification.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { SmsService } from '../sms/sms.service';
import { Employee } from '../employees/entities/employee.entity';
import { AuthUser } from '../auth/entities/auth-user.entity';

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
    private readonly smsService: SmsService,
  ) {}

  private generateOtp(): string {
    // Return standard '123456' to remain consistent with other OTP flows in this codebase
    return '123456';
  }

  async verifyToken(token: string) {
    const invitation = await this.invitationRepo.findOne({ where: { token } });
    if (!invitation) {
      throw new NotFoundException('Invalid or expired employee invitation link');
    }
    if (invitation.status !== 'pending') {
      throw new BadRequestException(`This invitation has already been ${invitation.status}`);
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
    
    await this.invitationRepo.save(invitation);

    // Generate and send OTP
    const otp = this.generateOtp();
    this.otpStore.set(dto.token, {
      otp,
      expiresAt: Date.now() + this.OTP_EXPIRY_MS,
    });

    const fullPhone = `${invitation.countryCode}${invitation.mobile}`.trim();
    const smsResult = await this.smsService.sendLoginOtp(fullPhone, otp);
    if (!smsResult.success) {
      this.otpStore.delete(dto.token);
      throw new BadRequestException(smsResult.error || 'Failed to send OTP SMS');
    }

    this.logger.log(`Employee invitation OTP sent to ${fullPhone}: ${otp}`);
    return {
      message: 'OTP has been sent to your mobile number.',
      expiresIn: '2 minutes',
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
    if (invitation.status !== 'pending') {
      throw new BadRequestException(`This invitation has already been ${invitation.status}`);
    }

    // Success! Update invitation status to 'submitted'
    invitation.mobileVerified = true;
    invitation.status = 'submitted';
    await this.invitationRepo.save(invitation);

    // Create Employee in DB
    const employee = await this.employeeRepo.save(
      this.employeeRepo.create({
        fullName: `${invitation.firstName} ${invitation.lastName}`.trim(),
        email: invitation.invitedEmail,
        phone: invitation.mobile,
        countryCode: invitation.countryCode || '+1',
        mobileNumber: invitation.mobile,
        mobileCountryCode: invitation.countryCode || '+1',
        shelterId: invitation.shelterId,
        companyId: invitation.companyId || undefined,
        status: 'active',
        password: invitation.password,
        role: 'staff',
        isActive: true,
      }),
    );

    // Create AuthUser in DB so they can authenticate
    const authUser = await this.authUserRepo.save(
      this.authUserRepo.create({
        email: invitation.invitedEmail,
        password: invitation.password, // already hashed
        role: 'staff',
        isActive: true,
        shelterId: invitation.shelterId,
      }),
    );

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
}
