import { Injectable, Logger, ConflictException, NotFoundException, BadRequestException, UnauthorizedException, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as XLSX from 'xlsx';
import { Employee } from './entities/employee.entity';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { UpdateEmployeeProfileDto } from './dto/update-employee-profile.dto';
import { EmployeesUploadExcelDto } from './dto/upload-excel.dto';
import { AuthUser } from '../auth/entities/auth-user.entity';
import { Shelter } from '../shelters/entities/shelter.entity';
import { Department } from '../departments/entities/department.entity';
import { EmailService } from '../email/email.service';
import { resolveCompanyIdForInsert, applyCompanyScopeToQueryBuilder, type CompanyListScope } from '../../common/utils/company-scope.utils';

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(AuthUser) private authUserRepo: Repository<AuthUser>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Department) private departmentRepo: Repository<Department>,
    private readonly emailService: EmailService,
  ) { }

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

  async create(createEmployeeDto: CreateEmployeeDto, shelterId: string, user?: { role?: string; userId?: string }) {
    if (!shelterId) throw new BadRequestException('Shelter ID is required.');

    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new NotFoundException(`Shelter with ID ${shelterId} not found`);

    if (createEmployeeDto.phone) createEmployeeDto.phone = createEmployeeDto.phone.replace(/-/g, '');
    const normalizedPhone = this.normalizePhoneFields(createEmployeeDto.phone, createEmployeeDto.countryCode);
    createEmployeeDto.phone = normalizedPhone.phone;
    createEmployeeDto.countryCode = normalizedPhone.countryCode;

    const dupEmail = await this.employeeRepo.findOne({ where: { email: createEmployeeDto.email, shelterId } });
    if (dupEmail) throw new ConflictException(`Employee with email ${createEmployeeDto.email} already exists in this shelter`);

    const dupPhone = await this.employeeRepo.findOne({
      where: { phone: createEmployeeDto.phone, countryCode: createEmployeeDto.countryCode, shelterId },
    });
    if (dupPhone) throw new ConflictException(`Employee with phone ${this.formatFullPhone(createEmployeeDto.phone, createEmployeeDto.countryCode)} already exists in this shelter`);

    const existingUser = await this.authUserRepo.findOne({ where: { email: createEmployeeDto.email } });
    if (existingUser) throw new ConflictException(`User with email ${createEmployeeDto.email} already exists`);

    // Resolve companyId: from JWT (company role) or from shelter's companyId
    const companyId = await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId);

    const hashedPassword = await bcrypt.hash(createEmployeeDto.password, 10);

    const authUser = await this.authUserRepo.save(this.authUserRepo.create({
      email: createEmployeeDto.email,
      password: hashedPassword,
      role: 'staff',
      isActive: true,
      shelterId,
      customRole: createEmployeeDto.customRole || undefined,
    }));

    const employee = await this.employeeRepo.save(this.employeeRepo.create({
      fullName: createEmployeeDto.fullName,
      email: createEmployeeDto.email,
      phone: createEmployeeDto.phone,
      countryCode: createEmployeeDto.countryCode,
      department: createEmployeeDto.department,
      sex: createEmployeeDto.sex,
      shelterId,
      companyId: companyId || undefined,
      status: createEmployeeDto.status || 'active',
      password: hashedPassword,
      role: 'staff',
      isActive: true,
      customRole: createEmployeeDto.customRole || undefined,
    }));

    const shelterObj = await this.shelterRepo.findOne({ where: { id: shelterId } });
    const [enriched] = await this.enrichWithDepartmentName([employee]);

    let departmentName: string | undefined;
    if (createEmployeeDto.department) {
      const deptId = Number(createEmployeeDto.department);
      if (!isNaN(deptId)) {
        const dept = await this.departmentRepo.findOne({ where: { departmentId: deptId as any } });
        if (dept) departmentName = dept.name;
      }
    }

    this.emailService.sendAccountCredentialsEmail(
      createEmployeeDto.email, createEmployeeDto.fullName,
      createEmployeeDto.email, createEmployeeDto.password, 'created', 'employee',
      { phone: this.formatFullPhone(createEmployeeDto.phone, createEmployeeDto.countryCode), department: departmentName || createEmployeeDto.department, sex: createEmployeeDto.sex, status: createEmployeeDto.status || 'active' },
      shelterObj?.fromEmail, shelterObj?.fromName,
    ).catch(error => this.logger.error(`Error sending email: ${error.message}`));

    const { password: _pw, ...employeeWithoutPassword } = enriched as any;
    return {
      message: 'Employee created successfully',
      employee: { ...employeeWithoutPassword, shelterId: shelter },
      authUser: { email: authUser.email, role: authUser.role, isActive: authUser.isActive },
    };
  }

  async findAll(shelterId?: string, departmentId?: string, onlyDeleted: boolean = false, search?: string, page: number = 1, limit: number = 10, sortBy?: string, sortOrder: 'ASC' | 'DESC' = 'DESC') {
    const qb = this.employeeRepo.createQueryBuilder('e');

    if (onlyDeleted) {
      qb.where('e.isDeleted = true');
    } else {
      qb.where('e.isDeleted = false');
    }
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    if (departmentId) qb.andWhere('e.department = :departmentId', { departmentId });
    if (search) {
      const s = `%${search.trim()}%`;
      qb.andWhere('(e.fullName ILIKE :s OR e.phone ILIKE :s OR e.email ILIKE :s)', { s });
    }

    const EMP_SORT_COLS: Record<string, string> = { fullName: 'e.fullName', email: 'e.email', department: 'e.department', status: 'e.status', createdAt: 'e.createdAt', shelterId: 'e.shelterId' };
    const empSortCol = EMP_SORT_COLS[sortBy || ''] || 'e.createdAt';
    qb.orderBy(empSortCol, sortOrder).skip((page - 1) * limit).take(limit);
    const [employees, total] = await qb.getManyAndCount();

    const enriched = await this.enrichWithDepartmentName(employees.map(e => ({ ...e })));

    // Batch-resolve shelter names so the admin Facility column is populated
    const uniqueShelterIds = [...new Set(enriched.map(e => e.shelterId).filter((id): id is string => typeof id === 'string' && !!id))];
    const shelterMap = new Map<string, { id: string; name: string; code: string }>();
    if (uniqueShelterIds.length > 0) {
      const shelterEntities = await this.shelterRepo.findBy({ id: In(uniqueShelterIds) });
      for (const s of shelterEntities) shelterMap.set(s.id, { id: s.id, name: s.name, code: s.code });
    }

    const data = enriched.map(emp => ({
      ...emp,
      shelterId: typeof emp.shelterId === 'string' ? (shelterMap.get(emp.shelterId) ?? emp.shelterId) : emp.shelterId,
      status: emp.isDeleted ? 'deleted' : emp.status,
    }));
    return { data, total, page, limit };
  }

  async findOne(id: string, shelterId?: string, showDeleted: boolean = false) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.id = :id', { id });
    if (!showDeleted) qb.andWhere('e.isDeleted = false');
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });

    const employee = await qb.getOne();
    if (!employee) throw new NotFoundException(`Employee with ID ${id} not found`);

    const shelter = await this.shelterRepo.findOne({ where: { id: employee.shelterId }, select: ['id', 'name', 'code'] });
    const [enriched] = await this.enrichWithDepartmentName([{ ...employee, shelterId: shelter }]);
    return { ...enriched, status: enriched.isDeleted ? 'deleted' : enriched.status };
  }

  async findByShelter(shelterId: string, departmentId?: string, onlyDeleted: boolean = false, search?: string, page: number = 1, limit: number = 10, sortBy?: string, sortOrder: 'ASC' | 'DESC' = 'DESC') {
    return this.findAll(shelterId, departmentId, onlyDeleted, search, page, limit, sortBy, sortOrder);
  }

  /** Company role: scope by companyId + optional shelterId. */
  async findAllByCompany(companyId: string, departmentId?: string, onlyDeleted: boolean = false, search?: string, page: number = 1, limit: number = 10, sortBy?: string, sortOrder: 'ASC' | 'DESC' = 'DESC', shelterId?: string) {
    const qb = this.employeeRepo.createQueryBuilder('e');
    qb.where(onlyDeleted ? 'e.isDeleted = true' : 'e.isDeleted = false');

    // Apply company scope: if shelterId provided, filter by both companyId AND shelterId
    // Otherwise filter by companyId only (all shelters of this company)
    const scope: CompanyListScope = { companyId, ...(shelterId ? { shelterId } : {}) };
    applyCompanyScopeToQueryBuilder(qb, 'e', scope);

    if (departmentId) qb.andWhere('e.department = :departmentId', { departmentId });
    if (search) {
      const s = `%${search.trim()}%`;
      qb.andWhere('(e.fullName ILIKE :s OR e.phone ILIKE :s OR e.email ILIKE :s)', { s });
    }
    const EMP_SORT_COLS: Record<string, string> = { fullName: 'e.fullName', email: 'e.email', department: 'e.department', status: 'e.status', createdAt: 'e.createdAt', shelterId: 'e.shelterId' };
    qb.orderBy(EMP_SORT_COLS[sortBy || ''] || 'e.createdAt', sortOrder).skip((page - 1) * limit).take(limit);
    const [employees, total] = await qb.getManyAndCount();
    const enriched = await this.enrichWithDepartmentName(employees.map(e => ({ ...e })));
    const uniqueShelterIds = [...new Set(enriched.map(e => e.shelterId).filter((id): id is string => typeof id === 'string' && !!id))];
    const shelterMap = new Map<string, { id: string; name: string; code: string }>();
    if (uniqueShelterIds.length > 0) {
      const shelterEntities = await this.shelterRepo.findBy({ id: In(uniqueShelterIds) });
      for (const s of shelterEntities) shelterMap.set(s.id, { id: s.id, name: s.name, code: s.code });
    }
    const data = enriched.map(emp => ({
      ...emp,
      shelterId: typeof emp.shelterId === 'string' ? (shelterMap.get(emp.shelterId) ?? emp.shelterId) : emp.shelterId,
      status: emp.isDeleted ? 'deleted' : emp.status,
    }));
    return { data, total, page, limit };
  }

  async getActiveEmployeeEmails(shelterId?: string): Promise<{ employees: Array<{ email: string; fullName: string; shelterId: string; phone?: string; countryCode?: string }>; count: number }> {
    try {
      const qb = this.employeeRepo.createQueryBuilder('e')
        .select(['e.email', 'e.fullName', 'e.shelterId', 'e.phone', 'e.countryCode'])
        .where('e.isDeleted = false')
        .andWhere('e.isActive = true');
      if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });

      const employees = await qb.getMany();
      const list = employees.filter(e => e.email).map(e => ({
        email: e.email,
        fullName: e.fullName || '',
        shelterId: e.shelterId || '',
        phone: e.phone || undefined,
        countryCode: e.countryCode || '+1',
      }));
      return { employees: list, count: list.length };
    } catch (error: any) {
      if (error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException(error?.message || 'Failed to get active employee emails');
    }
  }

  async findByEmail(email: string, shelterId?: string, showDeleted: boolean = false) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.email = :email', { email });
    if (!showDeleted) qb.andWhere('e.isDeleted = false');
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    const employee = await qb.getOne();
    if (!employee) return null;
    const [enriched] = await this.enrichWithDepartmentName([{ ...employee }]);
    return { ...enriched, status: enriched.isDeleted ? 'deleted' : enriched.status };
  }

  async findByPhone(phone: string, shelterId?: string, showDeleted: boolean = false) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.phone = :phone', { phone });
    if (!showDeleted) qb.andWhere('e.isDeleted = false');
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    const employee = await qb.getOne();
    if (!employee) return null;
    const [enriched] = await this.enrichWithDepartmentName([{ ...employee }]);
    return { ...enriched, status: enriched.isDeleted ? 'deleted' : enriched.status };
  }

  async getEmployeeData(email: string) {
    const employee = await this.employeeRepo.createQueryBuilder('e')
      .where('e.email = :email', { email })
      .andWhere("e.role = 'staff'")
      .andWhere('e.isDeleted = false')
      .getOne();
    if (!employee) throw new NotFoundException('Employee not found');
    if (!employee.isActive) throw new BadRequestException('Employee account is inactive');

    const shelter = await this.shelterRepo.findOne({ where: { id: employee.shelterId }, select: ['id', 'name', 'code', 'logo', 'profileLogo', 'organisationId', 'timezone'] as any });
    const [enriched] = await this.enrichWithDepartmentName([{ ...employee, shelterId: shelter }]);
    return {
      ...enriched,
      status: enriched.isDeleted ? 'deleted' : enriched.status,
      logo: (shelter as any)?.logo,
      profileLogo: (shelter as any)?.profileLogo,
      timezone: (shelter as any)?.timezone || 'America/New_York',
    };
  }

  async updateEmployeeProfile(email: string, updateProfileDto: UpdateEmployeeProfileDto) {
    const employee = await this.employeeRepo.findOne({ where: { email, role: 'staff' } });
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.isDeleted) throw new BadRequestException('Employee account is deleted');
    if (!employee.isActive) throw new BadRequestException('Employee account is inactive');

    if (updateProfileDto.phone !== undefined || updateProfileDto.countryCode !== undefined) {
      const normalizedPhone = this.normalizePhoneFields(
        updateProfileDto.phone ?? employee.phone,
        updateProfileDto.countryCode ?? employee.countryCode,
      );
      updateProfileDto.phone = normalizedPhone.phone;
      updateProfileDto.countryCode = normalizedPhone.countryCode;
    }
    if (updateProfileDto.mobileNumber !== undefined || updateProfileDto.mobileCountryCode !== undefined) {
      const normalizedMobile = this.normalizePhoneFields(
        updateProfileDto.mobileNumber ?? employee.mobileNumber,
        updateProfileDto.mobileCountryCode ?? employee.mobileCountryCode,
      );
      updateProfileDto.mobileNumber = normalizedMobile.phone;
      updateProfileDto.mobileCountryCode = normalizedMobile.countryCode;
    }

    if (updateProfileDto.email && updateProfileDto.email !== employee.email) {
      const dup = await this.employeeRepo.findOne({ where: { email: updateProfileDto.email, shelterId: employee.shelterId } });
      if (dup && dup.id !== employee.id) throw new ConflictException(`Employee with email ${updateProfileDto.email} already exists`);
      const authDup = await this.authUserRepo.findOne({ where: { email: updateProfileDto.email } });
      if (authDup) throw new ConflictException(`User with email ${updateProfileDto.email} already exists`);
    }
    if (
      (updateProfileDto.phone && updateProfileDto.phone !== employee.phone) ||
      (updateProfileDto.countryCode && updateProfileDto.countryCode !== employee.countryCode)
    ) {
      const dup = await this.employeeRepo.findOne({
        where: {
          phone: updateProfileDto.phone ?? employee.phone,
          countryCode: updateProfileDto.countryCode ?? employee.countryCode,
          shelterId: employee.shelterId,
        },
      });
      if (dup && dup.id !== employee.id) {
        throw new ConflictException(`Employee with phone ${this.formatFullPhone(updateProfileDto.phone ?? employee.phone, updateProfileDto.countryCode ?? employee.countryCode)} already exists`);
      }
    }

    const updateData: any = {};
    ['fullName','email','phone','countryCode','department','sex','status','profilePicture','firstName','lastName','mobileNumber','mobileCountryCode'].forEach(f => {
      if ((updateProfileDto as any)[f] !== undefined) updateData[f] = (updateProfileDto as any)[f];
    });

    if (updateProfileDto.password) {
      if (!updateProfileDto.currentPassword) throw new BadRequestException('Current password is required when updating password');
      const authUser = await this.authUserRepo.findOne({ where: { email: employee.email } });
      if (!authUser) throw new NotFoundException('Auth user not found for employee');
      const valid = await bcrypt.compare(updateProfileDto.currentPassword, authUser.password);
      if (!valid) throw new UnauthorizedException('Current password is incorrect');
      const hashed = await bcrypt.hash(updateProfileDto.password, 10);
      updateData.password = hashed;
      authUser.password = hashed;
      await this.authUserRepo.save(authUser);
    }

    Object.assign(employee, updateData);
    const updated = await this.employeeRepo.save(employee);

    if (updateProfileDto.email && updateProfileDto.email !== email) {
      const authUser = await this.authUserRepo.findOne({ where: { email } });
      if (authUser) { authUser.email = updateProfileDto.email; await this.authUserRepo.save(authUser); }
    }

    const [enriched] = await this.enrichWithDepartmentName([updated as any]);
    return { message: 'Employee profile updated successfully', employee: enriched };
  }

  async bulkUpload(uploadExcelDto: EmployeesUploadExcelDto, shelterId: string) {
    if (!shelterId) throw new BadRequestException('Shelter ID is required for bulk upload');
    const shelter = await this.shelterRepo.findOne({ where: { id: shelterId } });
    if (!shelter) throw new NotFoundException(`Shelter with ID ${shelterId} not found`);

    try {
      let base64Data = uploadExcelDto.file;
      if (base64Data.includes(',')) base64Data = base64Data.split(',')[1];
      else base64Data = base64Data.replace(/^data:.*;base64,/, '');

      const buffer = Buffer.from(base64Data, 'base64');
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const data = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
      if (!data || data.length === 0) throw new BadRequestException('Excel file is empty');

      const results = { created: 0, skipped: 0, errors: [] as string[] };

      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any;
        const rowNumber = i + 2;
        try {
          let phoneVal = row['Phone'] || row['phone'] || '';
          const countryCodeVal = row['Country Code'] || row['countryCode'] || row['country_code'] || '+1';
          const normalizedPhone = this.normalizePhoneFields(String(phoneVal), String(countryCodeVal));

          const employeeData: CreateEmployeeDto = {
            fullName: row['Full Name'] || row['fullName'] || '',
            email: row['Email'] || row['email'] || '',
            phone: normalizedPhone.phone,
            countryCode: normalizedPhone.countryCode,
            department: row['Department'] || row['department'] || undefined,
            sex: row['Sex'] !== undefined ? parseInt(row['Sex']) : undefined,
            status: row['Status'] || row['status'] || 'active',
            password: row['Password'] || row['password'] || 'defaultPassword123',
          };
          if (!employeeData.fullName || !employeeData.email || !employeeData.phone) {
            results.errors.push(`Row ${rowNumber}: Missing required fields`); results.skipped++; continue;
          }

          const existing = await this.employeeRepo.createQueryBuilder('e')
            .where('e.shelterId = :shelterId', { shelterId })
            .andWhere('(e.email = :email OR (e.phone = :phone AND e.countryCode = :countryCode))', {
              email: employeeData.email,
              phone: employeeData.phone,
              countryCode: employeeData.countryCode,
            })
            .getOne();
          if (existing) { results.errors.push(`Row ${rowNumber}: Employee already exists`); results.skipped++; continue; }

          const hashedPassword = await bcrypt.hash(employeeData.password, 10);
          await this.authUserRepo.save(this.authUserRepo.create({ email: employeeData.email, password: hashedPassword, role: 'staff', isActive: true, shelterId }));
          await this.employeeRepo.save(this.employeeRepo.create({
            ...employeeData,
            shelterId,
            password: hashedPassword,
            role: 'staff',
            isActive: true,
          }));
          results.created++;
        } catch (error) {
          results.errors.push(`Row ${rowNumber}: ${error.message}`); results.skipped++;
        }
      }
      return { message: 'Bulk upload completed', results: { total: data.length, ...results } };
    } catch (error) {
      throw new BadRequestException(`Failed to process Excel file: ${error.message}`);
    }
  }

  async update(id: string, updateEmployeeDto: UpdateEmployeeDto, shelterId?: string) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.id = :id', { id });
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    const employee = await qb.getOne();
    if (!employee) throw new NotFoundException(`Employee with ID ${id} not found`);

    // Capture old state before any mutations (for update email diff)
    const oldData = {
      email: employee.email, fullName: employee.fullName, phone: employee.phone, countryCode: employee.countryCode,
      department: employee.department, sex: employee.sex, status: employee.status,
      isActive: employee.isActive,
    };

    if (updateEmployeeDto.phone !== undefined || updateEmployeeDto.countryCode !== undefined) {
      const normalizedPhone = this.normalizePhoneFields(
        updateEmployeeDto.phone ?? employee.phone,
        updateEmployeeDto.countryCode ?? employee.countryCode,
      );
      updateEmployeeDto.phone = normalizedPhone.phone;
      updateEmployeeDto.countryCode = normalizedPhone.countryCode;
    }

    if (updateEmployeeDto.email && updateEmployeeDto.email !== employee.email) {
      const dup = await this.employeeRepo.findOne({ where: { email: updateEmployeeDto.email, shelterId: shelterId || employee.shelterId } });
      if (dup && dup.id !== id) throw new ConflictException(`Employee with email ${updateEmployeeDto.email} already exists`);
      const authDup = await this.authUserRepo.findOne({ where: { email: updateEmployeeDto.email } });
      if (authDup) throw new ConflictException(`User with email ${updateEmployeeDto.email} already exists`);
    }
    if (updateEmployeeDto.phone && (
      updateEmployeeDto.phone !== employee.phone ||
      (updateEmployeeDto.countryCode ?? employee.countryCode) !== employee.countryCode
    )) {
      const dup = await this.employeeRepo.findOne({
        where: {
          phone: updateEmployeeDto.phone,
          countryCode: updateEmployeeDto.countryCode ?? employee.countryCode,
          shelterId: shelterId || employee.shelterId,
        },
      });
      if (dup && dup.id !== id) {
        throw new ConflictException(`Employee with phone ${this.formatFullPhone(updateEmployeeDto.phone, updateEmployeeDto.countryCode ?? employee.countryCode)} already exists`);
      }
    }

    const updateData: any = {};
    ['fullName','email','phone','countryCode','department','sex','status','isActive','customRole'].forEach(f => {
      if ((updateEmployeeDto as any)[f] !== undefined) updateData[f] = (updateEmployeeDto as any)[f];
    });

    // If status is being restored to active/inactive, also clear the soft-delete flag
    if (updateEmployeeDto.status === 'active' || updateEmployeeDto.status === 'inactive') {
      updateData.isDeleted = false;
    }

    if (updateEmployeeDto.password) {
      const hashed = await bcrypt.hash(updateEmployeeDto.password, 10);
      updateData.password = hashed;
      const authUser = await this.authUserRepo.findOne({ where: { email: employee.email } });
      if (authUser) { authUser.password = hashed; await this.authUserRepo.save(authUser); }
    }

    Object.assign(employee, updateData);
    const updated = await this.employeeRepo.save(employee);

    if (updateEmployeeDto.email && updateEmployeeDto.email !== employee.email) {
      const authUser = await this.authUserRepo.findOne({ where: { email: employee.email } });
      if (authUser) { authUser.email = updateEmployeeDto.email; await this.authUserRepo.save(authUser); }
    }
    if (updateEmployeeDto.isActive !== undefined) {
      const authUser = await this.authUserRepo.findOne({ where: { email: employee.email } });
      if (authUser) { authUser.isActive = updateEmployeeDto.isActive; await this.authUserRepo.save(authUser); }
    }

    const shelter = await this.shelterRepo.findOne({ where: { id: updated.shelterId }, select: ['id', 'name', 'code'] });
    const [enriched] = await this.enrichWithDepartmentName([{ ...updated, shelterId: shelter }]);

    // Send update email — fire-and-forget
    const updatedData = {
      email: updateEmployeeDto.email ?? oldData.email,
      fullName: updateEmployeeDto.fullName ?? oldData.fullName,
      phone: this.formatFullPhone(
        updateEmployeeDto.phone ?? oldData.phone,
        updateEmployeeDto.countryCode ?? oldData.countryCode,
      ),
      department: updateEmployeeDto.department ?? oldData.department,
      sex: updateEmployeeDto.sex ?? oldData.sex,
      status: updateEmployeeDto.status ?? oldData.status,
      isActive: updateEmployeeDto.isActive ?? oldData.isActive,
      password: updateEmployeeDto.password,
    };
    this.emailService.sendEmployeeUpdateEmail(
      updatedData.email || oldData.email,
      updatedData.fullName || oldData.fullName || 'Employee',
      updatedData,
      oldData,
    ).catch(err => this.logger.error(`Error sending employee update email: ${err.message}`));

    return { message: 'Employee updated successfully', employee: { ...enriched, status: enriched.isDeleted ? 'deleted' : enriched.status } };
  }

  async assignRole(id: string, customRole: string | null, shelterId?: string) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.id = :id', { id }).andWhere('e.isDeleted = false');
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    const employee = await qb.getOne();
    if (!employee) throw new NotFoundException(`Employee with ID ${id} not found`);

    employee.customRole = customRole ?? undefined;
    const updated = await this.employeeRepo.save(employee);
    const [enriched] = await this.enrichWithDepartmentName([{ ...updated }]);
    return {
      message: customRole ? `Role "${customRole}" assigned successfully` : 'Role removed successfully',
      employee: enriched,
    };
  }

  async softDelete(id: string, shelterId?: string) {
    const qb = this.employeeRepo.createQueryBuilder('e').where('e.id = :id', { id }).andWhere('e.isDeleted = false');
    if (shelterId) qb.andWhere('e.shelterId = :shelterId', { shelterId });
    const employee = await qb.getOne();
    if (!employee) throw new NotFoundException(`Employee with ID ${id} not found or already deleted`);

    employee.isDeleted = true;
    employee.isActive = false;
    employee.status = 'deleted';
    const updated = await this.employeeRepo.save(employee);

    const authUser = await this.authUserRepo.findOne({ where: { email: employee.email } });
    if (authUser) { authUser.isActive = false; await this.authUserRepo.save(authUser); }

    const [enriched] = await this.enrichWithDepartmentName([{ ...updated }]);
    return { message: 'Employee deleted successfully (soft delete)', employee: { ...enriched, status: 'deleted' } };
  }

  private async enrichWithDepartmentName(employees: Array<any>): Promise<Array<any>> {
    if (!employees || employees.length === 0) return [];

    const deptIds = [...new Set(employees.map(e => Number(e.department)).filter(id => !isNaN(id)))];
    if (deptIds.length === 0) return employees.map(e => ({ ...e, departmentId: e.department ?? null, departmentName: null }));

    const departments = await this.departmentRepo.createQueryBuilder('d')
      .select(['d.departmentId', 'd.name'])
      .where('d.departmentId IN (:...ids)', { ids: deptIds })
      .getMany();

    const deptMap = new Map<number, string>(departments.map(d => [d.departmentId as number, d.name]));
    return employees.map(e => {
      const deptId = e.department !== undefined ? Number(e.department) : undefined;
      return { ...e, departmentId: deptId ?? null, departmentName: (deptId && !isNaN(deptId)) ? deptMap.get(deptId) ?? null : null };
    });
  }
}
