import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { EmployeeInvitation } from './entities/employee-invitation.entity';
import { CreateEmployeeInvitationDto } from './dto/create-employee-invitation.dto';
import { Employee } from '../employees/entities/employee.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { EmailService } from '../email/email.service';
import { CompanyListScope } from '../../common/utils/company-scope.utils';

@Injectable()
export class EmployeeInvitationsService {
  private readonly logger = new Logger(EmployeeInvitationsService.name);

  constructor(
    @InjectRepository(EmployeeInvitation)
    private readonly employeeInvitationRepo: Repository<EmployeeInvitation>,
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
    private readonly emailService: EmailService,
    private readonly configService: ConfigService,
  ) {}

  async create(
    dto: CreateEmployeeInvitationDto,
    user: { role?: string; userId?: string; shelterId?: string },
  ) {
    const email = dto.email.trim().toLowerCase();

    // 1. Resolve shelterId
    const shelterId = dto.shelterId || user.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required.');
    }

    // 2. Verify shelter exists
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) {
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);
    }

    // 3. Resolve companyId
    let companyId: string | undefined;
    if (user.role === 'company' && user.userId) {
      companyId = user.userId;
    } else {
      companyId = shelter.companyId;
    }

    // 4. Validate if email is already an employee in this shelter/company
    const existingEmployee = await this.employeeRepo.findOne({
      where: { email, isDeleted: false },
    });
    if (existingEmployee) {
      throw new ConflictException(`An active employee with the email address ${dto.email} already exists.`);
    }

    // 5. Validate if there's already a pending invitation for this email in the system
    const existingInvitation = await this.employeeInvitationRepo.findOne({
      where: { invitedEmail: email, status: 'pending' },
    });
    if (existingInvitation) {
      throw new ConflictException(`An invitation has already been sent to ${dto.email} and is currently pending.`);
    }

    // 6. Generate dynamic secure unique token
    const token = randomBytes(16).toString('hex');

    // 7. Save invitation record in database
    const invitation = this.employeeInvitationRepo.create({
      firstName: dto.firstName,
      lastName: dto.lastName,
      invitedEmail: email,
      token,
      status: 'pending',
      shelterId,
      companyId,
    });

    const savedInvitation = await this.employeeInvitationRepo.save(invitation);

    // 8. Build dynamic link using FRONTEND_URL environment variable
    const frontendUrl = (this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000').replace(/\/$/, '');
    const verificationUrl = `${frontendUrl}/employee/verify?token=${token}`;

    // 9. Dispatch self-verification email
    const emailResult = await this.emailService.sendEmployeeInvitationEmail(
      email,
      `${dto.firstName} ${dto.lastName}`,
      verificationUrl,
    );

    if (!emailResult.success) {
      this.logger.warn(`Failed to send onboarding verification email to ${email}: ${emailResult.error}`);
    }

    return savedInvitation;
  }

  async findAll(scope: CompanyListScope) {
    const where: any = {};
    if (scope.companyId) {
      where.companyId = scope.companyId;
    }
    if (scope.shelterId) {
      where.shelterId = scope.shelterId;
    }

    return this.employeeInvitationRepo.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  async remove(id: string, scope: CompanyListScope) {
    const invitation = await this.employeeInvitationRepo.findOne({ where: { id } });
    if (!invitation) {
      throw new NotFoundException(`Invitation with ID ${id} not found.`);
    }

    // Permission enforcement:
    if (scope.companyId && invitation.companyId !== scope.companyId) {
      throw new UnauthorizedException('You do not have permission to delete this invitation.');
    }
    if (scope.shelterId && invitation.shelterId !== scope.shelterId) {
      throw new UnauthorizedException('You do not have permission to delete this invitation.');
    }

    await this.employeeInvitationRepo.remove(invitation);
    return { success: true, message: 'Invitation deleted successfully.' };
  }
}
