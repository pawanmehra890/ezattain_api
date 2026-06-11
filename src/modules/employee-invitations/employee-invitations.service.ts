import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import * as bcrypt from "bcrypt";
import { randomBytes } from "crypto";
import { CreateEmployeeInvitationDto } from "./dto/create-employee-invitation.dto";
import { SubmitVerificationDto } from "./dto/submit-verification.dto";
import { VerifyOtpDto } from "./dto/verify-otp.dto";
import { SmsService } from "../sms/sms.service";
import { EmailService } from "../email/email.service";
import { ConfigService } from "@nestjs/config";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { VerifyEmployeeInvitationDto } from "./dto/verify-employee-invitation.dto";
import { RejectEmployeeInvitationDto } from "./dto/reject-employee-invitation.dto";
import { Role } from "../roles/entities/role.entity";
import {
  assertEmployeeEmailAvailable,
  assertStaffPhoneUniqueForCompany,
  normalizeStaffEmail,
} from "../../common/utils/staff-uniqueness.utils";
import { formatPersonName } from "../../common/utils/name.utils";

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
    return "123456";
    // return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private async getPrimaryFacilityId(
    authUserId: string,
  ): Promise<string | undefined> {
    const mapping = await this.employeeFacilityRepo.findOne({
      where: { employeId: authUserId },
      order: { createdAt: "ASC" },
    });
    return mapping?.facilityId;
  }

  private async mapAuthUserToInvitation(user: AuthUser) {
    const shelterId = await this.getPrimaryFacilityId(user.id);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      invitedEmail: user.email,
      mobile: user.mobileNumber,
      countryCode: user.countryCode,
      country: user.country,
      state: user.state,
      city: user.city,
      address: user.address,
      zipcode: user.zipcode,
      shelterId,
      companyId: user.parentId,
      status: user.invitationStatus,
      role: user.role,
      mobileVerified: user.mobileVerified,
      isPhoneVerified: user.isPhoneVerified,
      isWhatsappVerified: user.isWhatsappVerified,
      isEmailVerified: user.isEmailVerified,
      whatsappNumber: user.whatsappNumber,
      whatsappCountryCode: user.whatsappCountryCode,
      rejectionReason: user.rejectionReason,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }



  private async findByToken(token: string): Promise<AuthUser> {
    const user = await this.authUserRepo.findOne({
      where: { invitationToken: token, isInvited: true },
    });
    if (!user) {
      throw new NotFoundException(
        "Invalid or expired employee invitation link",
      );
    }
    return user;
  }

  async verifyToken(token: string) {
    const user = await this.findByToken(token);
    if (
      user.invitationStatus !== "pending" &&
      user.invitationStatus !== "otp_sent"
    ) {
      throw new BadRequestException(
        `Cannot verify OTP – invitation status is ${user.invitationStatus}`,
      );
    }
    return await this.mapAuthUserToInvitation(user);
  }

  async submitVerification(dto: SubmitVerificationDto) {
    const user = await this.findByToken(dto.token);

    const now = new Date();
    const ageMs = now.getTime() - user.createdAt.getTime();
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    if (ageMs > ONE_DAY_MS) {
      throw new NotFoundException(
        "Invalid or expired employee invitation link",
      );
    }

    if (
      user.invitationStatus !== "pending" &&
      user.invitationStatus !== "otp_sent"
    ) {
      throw new BadRequestException(
        `This invitation has already been ${user.invitationStatus}`,
      );
    }

    const phoneDigits = dto.mobile.replace(/\D/g, "");
    await assertStaffPhoneUniqueForCompany(
      this.authUserRepo,
      user.parentId,
      phoneDigits,
      user.id,
    );

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    user.firstName = dto.firstName;
    user.lastName = dto.lastName;
    user.mobileNumber = phoneDigits;
    user.countryCode = dto.countryCode || "+1";
    user.address = dto.address;
    user.country = dto.country;
    user.state = dto.state;
    user.city = dto.city;
    user.zipcode = dto.zipcode;
    user.password = hashedPassword;

    await this.authUserRepo.save(user);

    const otp = this.generateOtp();
    this.otpStore.set(dto.token, {
      otp,
      expiresAt: Date.now() + this.OTP_EXPIRY_MS,
    });

    user.invitationStatus = "otp_sent";
    await this.authUserRepo.save(user);

    const fullPhone = `${user.countryCode}${user.mobileNumber}`.trim();
    const smsResult = await this.smsService.sendLoginOtp(fullPhone, otp);
    if (!smsResult.success) {
      this.logger.warn(
        `Failed to send OTP SMS to ${fullPhone}: ${smsResult.error}`,
      );
    }

    this.logger.log(`Employee invitation OTP sent to ${fullPhone}: ${otp}`);
    return {
      statusCode: 200,
      message: "Success",
      data: {
        message: "OTP has been sent to your mobile number.",
        expiresIn: "2 minutes",
        otp,
      },
    };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    const stored = this.otpStore.get(dto.token);
    if (!stored) {
      throw new BadRequestException(
        "OTP not found or has expired. Please submit the form again.",
      );
    }
    if (Date.now() > stored.expiresAt) {
      this.otpStore.delete(dto.token);
      throw new BadRequestException(
        "OTP has expired. Please submit the form again.",
      );
    }
    if (stored.otp !== dto.otp) {
      throw new BadRequestException("Invalid OTP. Please check and try again.");
    }

    const user = await this.findByToken(dto.token);
    if (user.invitationStatus !== "otp_sent") {
      throw new BadRequestException(
        `OTP has not been sent or invitation status is ${user.invitationStatus}`,
      );
    }

    user.mobileVerified = true;
    user.invitationStatus = "submitted";
    user.activatedAt = new Date();
    await this.authUserRepo.save(user);

    this.otpStore.delete(dto.token);
    this.logger.log(
      `Employee verification successful for ${user.email}. Auth user ID: ${user.id}`,
    );

    return {
      message: "Your verification has been completed successfully.",
      employee: {
        id: user.id,
        fullName: `${user.firstName || ""} ${user.lastName || ""}`.trim(),
        email: user.email,
      },
    };
  }

  async findAll(scope: {
    companyId?: string;
    shelterId?: string;
    role?: string;
    userId?: string;
  }) {
    const qb = this.authUserRepo.createQueryBuilder("u");
    qb.where("u.isInvited = true");

    if (scope.role !== "admin") {
      if (scope.shelterId) {
        qb.andWhere(
          `u.id IN (SELECT ef.employe_id FROM employee_facilities ef WHERE ef.facility_id = :shelterId)`,
          { shelterId: scope.shelterId },
        );
      } else if (scope.companyId || scope.userId) {
        const parentId = scope.companyId || scope.userId;
        qb.andWhere("u.parentId = :parentId", { parentId });
      }
    }

    qb.orderBy("u.createdAt", "DESC");
    const users = await qb.getMany();
    const data = await Promise.all(
      users.map((u) => this.mapAuthUserToInvitation(u)),
    );
    return { data };
  }

  async inviteEmployee(dto: CreateEmployeeInvitationDto, reqUser: any) {
    const { invitedEmail, firstName, lastName, shelterId, role, facilityId } =
      dto;
    const normalizedEmail = normalizeStaffEmail(invitedEmail);

    const finalShelterId =
      shelterId || facilityId || reqUser?.shelterId || null;
    const parentId = reqUser?.userId || reqUser?.id;

    if (!parentId) {
      throw new BadRequestException(
        "Company context is required to invite an employee.",
      );
    }

    await assertEmployeeEmailAvailable(
      this.authUserRepo,
      parentId,
      normalizedEmail,
    );

    const token = randomBytes(16).toString("hex");
    const placeholderPassword = await bcrypt.hash(
      randomBytes(32).toString("hex"),
      10,
    );

    const newUser = this.authUserRepo.create({
      email: normalizedEmail,
      firstName: formatPersonName(firstName),
      lastName: formatPersonName(lastName),
      password: placeholderPassword,
      role: role || "staff",
      parentId,
      isInvited: true,
      invitationStatus: "pending",
      invitationToken: token,
      isActive: false,
      mobileVerified: false,
    });

    const saved = await this.authUserRepo.save(newUser);

    if (finalShelterId) {
      await this.employeeFacilityRepo.save(
        this.employeeFacilityRepo.create({
          employeId: saved.id,
          facilityId: finalShelterId,
        }),
      );
    }

    const frontendUrl = (
      this.configService.get<string>("FRONTEND_URL") || "http://localhost:3000"
    ).replace(/\/$/, "");
    const invitationLink = `${frontendUrl}/employee/verify?token=${token}`;

    const userName =
      `${firstName || ""} ${lastName || ""}`.trim() || "Employee";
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
        to: normalizedEmail,
        subject: "You have been invited to join EZAttain!",
        html: emailHtml,
      });
    } catch (err) {
      this.logger.error(`Error sending invitation email: ${err.message}`);
    }

    return {
      message: "Employee invitation sent successfully.",
      data: {
        id: saved.id,
        invitedEmail: saved.email,
        token: saved.invitationToken,
        status: saved.invitationStatus,
        invitationLink,
      },
    };
  }

  private async staffHasFacility(
    userId: string,
    facilityId: string,
  ): Promise<boolean> {
    return (
      (await this.employeeFacilityRepo.count({
        where: { employeId: userId, facilityId },
      })) > 0
    );
  }

  async remove(id: string, reqUser: any) {
    const user = await this.authUserRepo.findOne({
      where: { id, isInvited: true },
    });
    if (!user) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    if (reqUser?.role !== "admin") {
      const parentId = reqUser?.userId || reqUser?.id;
      if (reqUser?.shelterId) {
        const hasFacility = await this.staffHasFacility(
          user.id,
          reqUser.shelterId,
        );
        if (!hasFacility) {
          throw new BadRequestException(
            "You are not authorized to delete this invitation.",
          );
        }
      } else if (parentId && user.parentId !== parentId) {
        throw new BadRequestException(
          "You are not authorized to delete this invitation.",
        );
      }
    }

    await this.employeeFacilityRepo.delete({ employeId: user.id });
    await this.authUserRepo.remove(user);

    return {
      message: "Employee invitation cancelled successfully.",
    };
  }

  async verifyEmployeeInvitation(id: string, dto: VerifyEmployeeInvitationDto) {
    const user = await this.authUserRepo.findOne({
      where: { id, isInvited: true },
    });
    if (!user) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    if (user.invitationStatus === "rejected") {
      throw new BadRequestException(
        "Cannot verify a rejected employee invitation.",
      );
    }

    let finalRole = dto.role;
    let finalCustomRole: string | undefined = undefined;

    const isUuid =
      /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
        dto.role,
      );
    if (isUuid) {
      const roleEntity = await this.roleRepo.findOne({
        where: { id: dto.role },
      });
      if (roleEntity) {
        finalCustomRole = roleEntity.name;
        finalRole = "staff";
      } else {
        finalRole = "staff";
      }
    }

    user.invitationStatus = "verified";
    user.isInvited = false;
    user.role = finalRole;
    user.customRole = finalCustomRole || undefined;
    user.rejectionReason = undefined;
    user.isActive = true;
    user.invitationToken = null as any;
    user.activatedAt = new Date();

    await this.authUserRepo.save(user);

    await this.employeeFacilityRepo.delete({ employeId: user.id });

    if (dto.facilityIds && dto.facilityIds.length > 0) {
      const mappings = dto.facilityIds.map((facilityId) =>
        this.employeeFacilityRepo.create({
          employeId: user.id,
          facilityId,
        }),
      );
      await this.employeeFacilityRepo.save(mappings);
    }

    this.logger.log(
      `Employee invitation verified successfully for ID ${id}. Assigned role: ${dto.role}, facilities: ${dto.facilityIds?.join(", ") || "none"}`,
    );

    return {
      statusCode: 200,
      message: "Success",
    };
  }

  async rejectEmployeeInvitation(id: string, dto: RejectEmployeeInvitationDto) {
    const user = await this.authUserRepo.findOne({
      where: { id, isInvited: true },
    });
    if (!user) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    user.invitationStatus = "rejected";
    user.isActive = false;
    user.invitationToken = null as any;
    if (dto.rejectionReason) {
      user.rejectionReason = dto.rejectionReason;
    }
    await this.authUserRepo.save(user);

    await this.employeeFacilityRepo.delete({ employeId: user.id });

    this.logger.log(
      `Employee invitation rejected successfully for ID ${id}. Reason: ${dto.rejectionReason || "None"}`,
    );

    return {
      statusCode: 200,
      message: "Success",
    };
  }

  async getInvitationByToken(token: string) {
    const user = await this.findByToken(token);
    return await this.mapAuthUserToInvitation(user);
  }
}
