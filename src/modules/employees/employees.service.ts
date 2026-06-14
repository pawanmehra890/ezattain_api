import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  InternalServerErrorException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, In } from "typeorm";
import * as bcrypt from "bcrypt";
import * as XLSX from "xlsx";
import { CreateEmployeeDto } from "./dto/create-employee.dto";
import { UpdateEmployeeDto } from "./dto/update-employee.dto";
import { UpdateEmployeeProfileDto } from "./dto/update-employee-profile.dto";
import { EmployeesUploadExcelDto } from "./dto/upload-excel.dto";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Department } from "../departments/entities/department.entity";
import { EmployeeFacility } from "./entities/employee-facility.entity";
import { EmailService } from "../email/email.service";
import {
  resolveCompanyIdForInsert,
  type CompanyListScope,
} from "../../common/utils/company-scope.utils";
import {
  assertEmployeeEmailAvailable,
  assertStaffEmailUniqueForCompany,
  assertStaffPhoneUniqueForCompany,
  normalizeStaffEmail,
} from "../../common/utils/staff-uniqueness.utils";
import { formatPersonName } from "../../common/utils/name.utils";

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    @InjectRepository(AuthUser) private authUserRepo: Repository<AuthUser>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Department)
    private departmentRepo: Repository<Department>,
    @InjectRepository(EmployeeFacility)
    private employeeFacilityRepo: Repository<EmployeeFacility>,
    private readonly emailService: EmailService,
  ) {}

  private fullNameFromUser(user: AuthUser): string {
    return (
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      user.email
    );
  }

  private mapAuthUserToEmployee(
    user: AuthUser,
    shelter?: { id: string; name: string; code?: string } | string | null,
  ) {
    return {
      id: user.id,
      fullName: this.fullNameFromUser(user),
      email: user.email,
      phone: user.mobileNumber,
      countryCode: user.countryCode,
      department: user.department,
      sex: user.sex,
      shelterId: shelter ?? null,
      status: user.isDeleted ? "deleted" : user.status,
      role: user.role,
      customRole: user.customRole,
      isActive: user.isActive,
      isDeleted: user.isDeleted,
      whatsappNumber: user.whatsappNumber,
      whatsappCountryCode: user.whatsappCountryCode,
      isPhoneVerified: user.isPhoneVerified,
      isWhatsappVerified: user.isWhatsappVerified,
      isEmailVerified: user.isEmailVerified,
      profilePicture: user.profilePicture,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private applyFacilityScope(
    qb: ReturnType<typeof this.buildStaffListQuery>,
    shelterId: string,
  ) {
    qb.andWhere(
      `u.id IN (SELECT ef.employe_id FROM employee_facilities ef WHERE ef.facility_id = :facilityId)`,
      { facilityId: shelterId },
    );
  }

  private async getPrimaryFacilityMap(
    userIds: string[],
  ): Promise<Map<string, string>> {
    if (!userIds.length) return new Map();
    const rows = await this.employeeFacilityRepo.find({
      where: { employeId: In(userIds) },
      order: { createdAt: "ASC" },
    });
    const map = new Map<string, string>();
    for (const row of rows) {
      if (!map.has(row.employeId)) map.set(row.employeId, row.facilityId);
    }
    return map;
  }

  private async attachPrimaryFacilities<
    T extends { id: string; shelterId?: unknown },
  >(rows: T[]) {
    const facilityMap = await this.getPrimaryFacilityMap(rows.map((r) => r.id));
    return rows.map((row) => ({
      ...row,
      shelterId: facilityMap.get(row.id) ?? row.shelterId ?? null,
    }));
  }

  private buildStaffListQuery(onlyDeleted: boolean) {
    const qb = this.authUserRepo.createQueryBuilder("u");
    qb.where(`u.role = 'staff'`);
    qb.andWhere("u.isInvited = false");
    qb.andWhere(onlyDeleted ? "u.isDeleted = true" : "u.isDeleted = false");
    return qb;
  }

  private applyCompanyStaffScope(
    qb: ReturnType<typeof this.buildStaffListQuery>,
    scope: CompanyListScope,
  ) {
    if (scope.companyId) {
      qb.andWhere("u.parentId = :companyId", { companyId: scope.companyId });
    }
    if (scope.shelterId) {
      this.applyFacilityScope(qb, scope.shelterId);
    }
  }

  private async staffHasFacility(
    userId: string,
    facilityId: string,
  ): Promise<boolean> {
    const count = await this.employeeFacilityRepo.count({
      where: { employeId: userId, facilityId },
    });
    return count > 0;
  }

  private async attachShelterNames(
    rows: Array<ReturnType<typeof this.mapAuthUserToEmployee>>,
  ) {
    const uniqueShelterIds = [
      ...new Set(
        rows
          .map((e) => (typeof e.shelterId === "string" ? e.shelterId : null))
          .filter(Boolean) as string[],
      ),
    ];
    const shelterMap = new Map<
      string,
      { id: string; name: string; code?: string }
    >();
    if (uniqueShelterIds.length > 0) {
      const shelterEntities = await this.shelterRepo.findBy({
        id: In(uniqueShelterIds),
      });
      for (const s of shelterEntities)
        shelterMap.set(s.id, { id: s.id, name: s.name, code: s.code });
    }
    return rows.map((emp) => ({
      ...emp,
      shelterId:
        typeof emp.shelterId === "string"
          ? (shelterMap.get(emp.shelterId) ?? emp.shelterId)
          : emp.shelterId,
    }));
  }

  private async findStaffById(
    id: string,
    shelterId?: string,
    showDeleted = false,
  ): Promise<AuthUser> {
    const qb = this.authUserRepo
      .createQueryBuilder("u")
      .where("u.id = :id", { id })
      .andWhere(`u.role = 'staff'`);
    if (!showDeleted) qb.andWhere("u.isDeleted = false");
    const user = await qb.getOne();
    if (!user) throw new NotFoundException(`Employee with ID ${id} not found`);
    if (shelterId && !(await this.staffHasFacility(user.id, shelterId))) {
      throw new NotFoundException(`Employee with ID ${id} not found`);
    }
    return user;
  }

  async create(
    createEmployeeDto: CreateEmployeeDto,
    shelterId: string,
    user?: { role?: string; userId?: string },
  ) {
    if (!shelterId) throw new BadRequestException("Shelter ID is required.");

    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);

    const normalizedEmail = normalizeStaffEmail(createEmployeeDto.email);
    const parentId = await resolveCompanyIdForInsert(
      this.shelterRepo,
      user,
      shelterId,
    );

    await assertEmployeeEmailAvailable(
      this.authUserRepo,
      parentId,
      normalizedEmail,
    );
    await assertStaffPhoneUniqueForCompany(
      this.authUserRepo,
      parentId,
      createEmployeeDto.phone,
    );

    const hashedPassword = await bcrypt.hash(createEmployeeDto.password, 10);

    const nameParts = createEmployeeDto.fullName.trim().split(/\s+/);
    const firstName = formatPersonName(nameParts[0] || "");
    const lastName = formatPersonName(nameParts.slice(1).join(" ") || "");
    const countryCode = createEmployeeDto.countryCode || "+1";

    const authUser = await this.authUserRepo.save(
      this.authUserRepo.create({
        email: normalizedEmail,
        password: hashedPassword,
        role: "staff",
        isActive: true,
        isDeleted: false,
        status: createEmployeeDto.status || "active",
        firstName,
        lastName,
        mobileNumber: createEmployeeDto.phone,
        countryCode,
        department: createEmployeeDto.department,
        sex: createEmployeeDto.sex,
        customRole: createEmployeeDto.customRole || undefined,
        parentId,
        isInvited: false,
        invitationStatus: "verified",
        mobileVerified: true,
        activatedAt: new Date(),
      }),
    );

    await this.employeeFacilityRepo.save(
      this.employeeFacilityRepo.create({
        employeId: authUser.id,
        facilityId: shelterId,
      }),
    );

    const shelterObj = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    const employeeRow = this.mapAuthUserToEmployee(
      authUser,
      shelterObj
        ? { id: shelterObj.id, name: shelterObj.name, code: shelterObj.code }
        : null,
    );
    const [enriched] = await this.enrichWithDepartmentName([employeeRow]);

    let departmentName: string | undefined;
    if (createEmployeeDto.department) {
      const deptId = Number(createEmployeeDto.department);
      if (!isNaN(deptId)) {
        const dept = await this.departmentRepo.findOne({
          where: { departmentId: deptId as any },
        });
        if (dept) departmentName = dept.name;
      } else {
        const dept = await this.departmentRepo.findOne({
          where: { id: createEmployeeDto.department },
        });
        if (dept) departmentName = dept.name;
      }
    }

    this.emailService
      .sendAccountCredentialsEmail(
        createEmployeeDto.email,
        createEmployeeDto.fullName,
        createEmployeeDto.email,
        createEmployeeDto.password,
        "created",
        "employee",
        {
          phone: createEmployeeDto.phone,
          department: departmentName || createEmployeeDto.department,
          sex: createEmployeeDto.sex,
          status: createEmployeeDto.status || "active",
        },
        shelterObj?.fromEmail,
        shelterObj?.fromName,
      )
      .catch((error) =>
        this.logger.error(`Error sending email: ${error.message}`),
      );

    return {
      message: "Employee created successfully",
      employee: enriched,
      authUser: {
        id: authUser.id,
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  async findAll(
    shelterId?: string,
    departmentId?: string,
    onlyDeleted = false,
    search?: string,
    page = 1,
    limit = 10,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    const qb = this.buildStaffListQuery(onlyDeleted);
    if (shelterId) this.applyFacilityScope(qb, shelterId);
    if (departmentId)
      qb.andWhere("u.department = :departmentId", { departmentId });
    if (search) {
      const s = `%${search.trim()}%`;
      qb.andWhere(
        `(u.firstName ILIKE :s OR u.lastName ILIKE :s OR u.email ILIKE :s OR u.mobileNumber ILIKE :s)`,
        { s },
      );
    }

    const SORT_COLS: Record<string, string> = {
      fullName: "u.firstName",
      email: "u.email",
      department: "u.department",
      status: "u.status",
      createdAt: "u.createdAt",
    };
    qb.orderBy(SORT_COLS[sortBy || ""] || "u.createdAt", sortOrder)
      .skip((page - 1) * limit)
      .take(limit);
    const [users, total] = await qb.getManyAndCount();

    const withFacilities = await this.attachPrimaryFacilities(
      users.map((u) => this.mapAuthUserToEmployee(u)),
    );
    const enriched = await this.enrichWithDepartmentName(withFacilities);
    const data = await this.attachShelterNames(enriched);
    return { data, total, page, limit };
  }

  async findOne(id: string, shelterId?: string, showDeleted = false) {
    const user = await this.findStaffById(id, shelterId, showDeleted);
    const facilityMap = await this.getPrimaryFacilityMap([user.id]);
    const primaryFacilityId = facilityMap.get(user.id);
    const shelter = primaryFacilityId
      ? await this.shelterRepo.findOne({
          where: { id: primaryFacilityId },
          select: ["id", "name", "code"],
        })
      : null;
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(user, shelter),
    ]);
    return enriched;
  }

  async findByShelter(
    shelterId: string,
    departmentId?: string,
    onlyDeleted = false,
    search?: string,
    page = 1,
    limit = 10,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    return this.findAll(
      shelterId,
      departmentId,
      onlyDeleted,
      search,
      page,
      limit,
      sortBy,
      sortOrder,
    );
  }

  async findAllByCompany(
    companyId: string,
    departmentId?: string,
    onlyDeleted = false,
    search?: string,
    page = 1,
    limit = 10,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
    shelterId?: string,
  ) {
    const qb = this.buildStaffListQuery(onlyDeleted);
    this.applyCompanyStaffScope(qb, {
      companyId,
      ...(shelterId ? { shelterId } : {}),
    });

    if (departmentId)
      qb.andWhere("u.department = :departmentId", { departmentId });
    if (search) {
      const s = `%${search.trim()}%`;
      qb.andWhere(
        `(u.firstName ILIKE :s OR u.lastName ILIKE :s OR u.email ILIKE :s OR u.mobileNumber ILIKE :s)`,
        { s },
      );
    }

    const SORT_COLS: Record<string, string> = {
      fullName: "u.firstName",
      email: "u.email",
      department: "u.department",
      status: "u.status",
      createdAt: "u.createdAt",
    };
    qb.orderBy(SORT_COLS[sortBy || ""] || "u.createdAt", sortOrder)
      .skip((page - 1) * limit)
      .take(limit);
    const [users, total] = await qb.getManyAndCount();

    const withFacilities = await this.attachPrimaryFacilities(
      users.map((u) => this.mapAuthUserToEmployee(u)),
    );
    const enriched = await this.enrichWithDepartmentName(withFacilities);
    const data = await this.attachShelterNames(enriched);
    return { data, total, page, limit };
  }

  async getActiveEmployeeEmails(shelterId?: string): Promise<{
    employees: Array<{
      email: string;
      fullName: string;
      shelterId: string;
      phone?: string;
      countryCode?: string;
      whatsappNumber?: string;
      whatsappCountryCode?: string;
      isWhatsappVerified?: boolean;
    }>;
    count: number;
  }> {
    try {
      const qb = this.authUserRepo
        .createQueryBuilder("u")
        .where(`u.role = 'staff'`)
        .andWhere("u.isDeleted = false")
        .andWhere("u.isActive = true")
        .andWhere("u.isInvited = false");
      if (shelterId) this.applyFacilityScope(qb, shelterId);

      const users = await qb.getMany();
      const withFacilities = await this.attachPrimaryFacilities(users);
      const list = users
        .filter((u) => u.email)
        .map((u) => ({
          email: u.email,
          fullName: this.fullNameFromUser(u),
          shelterId:
            (withFacilities.find((x) => x.id === u.id)?.shelterId as string) ||
            "",
          phone: u.mobileNumber || "",
          countryCode: u.countryCode || "+1",
          whatsappNumber: u.isWhatsappVerified ? u.whatsappNumber : undefined,
          whatsappCountryCode: u.isWhatsappVerified
            ? u.whatsappCountryCode || "+1"
            : undefined,
          isWhatsappVerified: u.isWhatsappVerified === true,
        }));
      return { employees: list, count: list.length };
    } catch (error: any) {
      if (error instanceof BadRequestException) throw error;
      throw new InternalServerErrorException(
        error?.message || "Failed to get active employee emails",
      );
    }
  }

  async findByEmail(email: string, shelterId?: string, showDeleted = false) {
    const qb = this.authUserRepo
      .createQueryBuilder("u")
      .where("u.email = :email", { email })
      .andWhere(`u.role = 'staff'`);
    if (!showDeleted) qb.andWhere("u.isDeleted = false");
    const user = await qb.getOne();
    if (!user) return null;
    if (shelterId && !(await this.staffHasFacility(user.id, shelterId)))
      return null;
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(user),
    ]);
    return enriched;
  }

  async findByPhone(phone: string, shelterId?: string, showDeleted = false) {
    const qb = this.authUserRepo
      .createQueryBuilder("u")
      .where("u.mobileNumber = :phone", { phone })
      .andWhere(`u.role = 'staff'`);
    if (!showDeleted) qb.andWhere("u.isDeleted = false");
    const user = await qb.getOne();
    if (!user) return null;
    if (shelterId && !(await this.staffHasFacility(user.id, shelterId)))
      return null;
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(user),
    ]);
    return enriched;
  }

  async getEmployeeData(email: string) {
    const user = await this.authUserRepo
      .createQueryBuilder("u")
      .where("u.email = :email", { email })
      .andWhere(`u.role = 'staff'`)
      .andWhere("u.isDeleted = false")
      .getOne();
    if (!user) throw new NotFoundException("Employee not found");
    if (!user.isActive)
      throw new BadRequestException("Employee account is inactive");

    const facilityMap = await this.getPrimaryFacilityMap([user.id]);
    const primaryFacilityId = facilityMap.get(user.id);
    const shelter = primaryFacilityId
      ? await this.shelterRepo.findOne({
          where: { id: primaryFacilityId },
          select: [
            "id",
            "name",
            "code",
            "logo",
            "profileLogo",
            "organisationId",
            "timezone",
          ] as any,
        })
      : null;
    const row = this.mapAuthUserToEmployee(
      user,
      shelter
        ? { id: shelter.id, name: shelter.name, code: shelter.code }
        : null,
    );
    const [enriched] = await this.enrichWithDepartmentName([row]);
    return {
      ...enriched,
      logo: (shelter as any)?.logo,
      profileLogo: (shelter as any)?.profileLogo,
      timezone:
        (shelter as any)?.timezone || user.timezone || "America/New_York",
    };
  }

  async updateEmployeeProfile(
    email: string,
    updateProfileDto: UpdateEmployeeProfileDto,
  ) {
    const user = await this.authUserRepo.findOne({
      where: { email, role: "staff" },
    });
    if (!user) throw new NotFoundException("Employee not found");
    if (user.isDeleted)
      throw new BadRequestException("Employee account is deleted");
    if (!user.isActive)
      throw new BadRequestException("Employee account is inactive");

    if (updateProfileDto.email && updateProfileDto.email !== user.email) {
      await assertEmployeeEmailAvailable(
        this.authUserRepo,
        user.parentId,
        updateProfileDto.email,
        user.id,
      );
    }
    if (
      updateProfileDto.phone &&
      updateProfileDto.phone !== user.mobileNumber
    ) {
      await assertStaffPhoneUniqueForCompany(
        this.authUserRepo,
        user.parentId,
        updateProfileDto.phone,
        user.id,
      );
    }

    if (updateProfileDto.fullName) {
      const parts = updateProfileDto.fullName.trim().split(/\s+/);
      user.firstName = parts[0] || "";
      user.lastName = parts.slice(1).join(" ") || "";
    }
    if (updateProfileDto.firstName !== undefined)
      user.firstName = updateProfileDto.firstName;
    if (updateProfileDto.lastName !== undefined)
      user.lastName = updateProfileDto.lastName;
    if (updateProfileDto.email !== undefined)
      user.email = updateProfileDto.email.trim().toLowerCase();
    if (updateProfileDto.phone !== undefined)
      user.mobileNumber = updateProfileDto.phone;
    if (updateProfileDto.department !== undefined)
      user.department = updateProfileDto.department;
    if (updateProfileDto.sex !== undefined) user.sex = updateProfileDto.sex;
    if (updateProfileDto.status !== undefined)
      user.status = updateProfileDto.status;
    if (updateProfileDto.profilePicture !== undefined)
      user.profilePicture = updateProfileDto.profilePicture;
    if (updateProfileDto.mobileNumber !== undefined)
      user.mobileNumber = updateProfileDto.mobileNumber;

    if (updateProfileDto.password) {
      if (!updateProfileDto.currentPassword)
        throw new BadRequestException(
          "Current password is required when updating password",
        );
      const valid = await bcrypt.compare(
        updateProfileDto.currentPassword,
        user.password,
      );
      if (!valid)
        throw new UnauthorizedException("Current password is incorrect");
      user.password = await bcrypt.hash(updateProfileDto.password, 10);
    }

    const updated = await this.authUserRepo.save(user);
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(updated),
    ]);
    return {
      message: "Employee profile updated successfully",
      employee: enriched,
    };
  }

  async bulkUpload(
    uploadExcelDto: EmployeesUploadExcelDto,
    shelterId: string,
    user?: { role?: string; userId?: string },
  ) {
    if (!shelterId)
      throw new BadRequestException("Shelter ID is required for bulk upload");
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new NotFoundException(`Shelter with ID ${shelterId} not found`);

    try {
      let base64Data = uploadExcelDto.file;
      if (base64Data.includes(",")) base64Data = base64Data.split(",")[1];
      else base64Data = base64Data.replace(/^data:.*;base64,/, "");

      const buffer = Buffer.from(base64Data, "base64");
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const data = XLSX.utils.sheet_to_json(
        workbook.Sheets[workbook.SheetNames[0]],
      );
      if (!data || data.length === 0)
        throw new BadRequestException("Excel file is empty");

      const results = { created: 0, skipped: 0, errors: [] as string[] };
      const parentId = user?.userId;

      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any;
        const rowNumber = i + 2;
        try {
          const employeeData: CreateEmployeeDto = {
            fullName: row["Full Name"] || row["fullName"] || "",
            email: row["Email"] || row["email"] || "",
            phone: row["Phone"] || row["phone"] || "",
            countryCode: row["Country Code"] || row["countryCode"] || "+1",
            department: row["Department"] || row["department"] || undefined,
            sex: row["Sex"] !== undefined ? parseInt(row["Sex"]) : undefined,
            status: row["Status"] || row["status"] || "active",
            password:
              row["Password"] || row["password"] || "defaultPassword123",
          };
          if (
            !employeeData.fullName ||
            !employeeData.email ||
            !employeeData.phone
          ) {
            results.errors.push(`Row ${rowNumber}: Missing required fields`);
            results.skipped++;
            continue;
          }

          await this.create(
            employeeData,
            shelterId,
            user ? { role: user.role, userId: parentId } : undefined,
          );
          results.created++;
        } catch (error) {
          results.errors.push(`Row ${rowNumber}: ${error.message}`);
          results.skipped++;
        }
      }
      return {
        message: "Bulk upload completed",
        results: { total: data.length, ...results },
      };
    } catch (error) {
      throw new BadRequestException(
        `Failed to process Excel file: ${error.message}`,
      );
    }
  }

  async update(
    id: string,
    updateEmployeeDto: UpdateEmployeeDto,
    shelterId?: string,
  ) {
    const user = await this.findStaffById(id, shelterId);

    const oldData = {
      email: user.email,
      fullName: this.fullNameFromUser(user),
      phone: user.mobileNumber,
      department: user.department,
      sex: user.sex,
      status: user.status,
      isActive: user.isActive,
    };

    if (updateEmployeeDto.email && updateEmployeeDto.email !== user.email) {
      await assertEmployeeEmailAvailable(
        this.authUserRepo,
        user.parentId,
        updateEmployeeDto.email,
        user.id,
      );
    }
    if (
      updateEmployeeDto.phone &&
      updateEmployeeDto.phone !== user.mobileNumber
    ) {
      await assertStaffPhoneUniqueForCompany(
        this.authUserRepo,
        user.parentId,
        updateEmployeeDto.phone,
        user.id,
      );
    }

    if (updateEmployeeDto.fullName) {
      const parts = updateEmployeeDto.fullName.trim().split(/\s+/);
      user.firstName = parts[0] || "";
      user.lastName = parts.slice(1).join(" ") || "";
    }
    if (updateEmployeeDto.email !== undefined)
      user.email = updateEmployeeDto.email.trim().toLowerCase();
    if (updateEmployeeDto.phone !== undefined)
      user.mobileNumber = updateEmployeeDto.phone;
    if (updateEmployeeDto.department !== undefined)
      user.department = updateEmployeeDto.department;
    if (updateEmployeeDto.sex !== undefined) user.sex = updateEmployeeDto.sex;
    if (updateEmployeeDto.customRole !== undefined)
      user.customRole = updateEmployeeDto.customRole || undefined;

    if (
      updateEmployeeDto.status === "active" ||
      updateEmployeeDto.status === "inactive"
    ) {
      user.isDeleted = false;
      user.status = updateEmployeeDto.status;
    } else if (updateEmployeeDto.status !== undefined) {
      user.status = updateEmployeeDto.status;
    }

    if (updateEmployeeDto.isActive !== undefined)
      user.isActive = updateEmployeeDto.isActive;
    if (updateEmployeeDto.password) {
      user.password = await bcrypt.hash(updateEmployeeDto.password, 10);
    }

    const updated = await this.authUserRepo.save(user);
    const facilityMap = await this.getPrimaryFacilityMap([updated.id]);
    const primaryFacilityId = facilityMap.get(updated.id);
    const shelter = primaryFacilityId
      ? await this.shelterRepo.findOne({
          where: { id: primaryFacilityId },
          select: ["id", "name", "code"],
        })
      : null;
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(updated, shelter),
    ]);

    const updatedData = {
      email: updateEmployeeDto.email ?? oldData.email,
      fullName: updateEmployeeDto.fullName ?? oldData.fullName,
      phone: updateEmployeeDto.phone ?? oldData.phone,
      department: updateEmployeeDto.department ?? oldData.department,
      sex: updateEmployeeDto.sex ?? oldData.sex,
      status: updateEmployeeDto.status ?? oldData.status,
      isActive: updateEmployeeDto.isActive ?? oldData.isActive,
      password: updateEmployeeDto.password,
    };

    // Resolve department names for email notifications
    let oldDeptName = oldData.department;
    let newDeptName = updatedData.department;

    if (oldData.department) {
      const deptId = Number(oldData.department);
      if (!isNaN(deptId)) {
        const dept = await this.departmentRepo.findOne({
          where: { departmentId: deptId as any },
        });
        if (dept) oldDeptName = dept.name;
      } else {
        const dept = await this.departmentRepo.findOne({
          where: { id: oldData.department },
        });
        if (dept) oldDeptName = dept.name;
      }
    }

    if (updatedData.department) {
      const deptId = Number(updatedData.department);
      if (!isNaN(deptId)) {
        const dept = await this.departmentRepo.findOne({
          where: { departmentId: deptId as any },
        });
        if (dept) newDeptName = dept.name;
      } else {
        const dept = await this.departmentRepo.findOne({
          where: { id: updatedData.department },
        });
        if (dept) newDeptName = dept.name;
      }
    }

    this.emailService
      .sendEmployeeUpdateEmail(
        updatedData.email || oldData.email,
        updatedData.fullName || oldData.fullName || "Employee",
        {
          ...updatedData,
          department: newDeptName,
        },
        {
          ...oldData,
          department: oldDeptName,
        },
      )
      .catch((err) =>
        this.logger.error(
          `Error sending employee update email: ${err.message}`,
        ),
      );

    return { message: "Employee updated successfully", employee: enriched };
  }

  async assignRole(id: string, customRole: string | null, shelterId?: string) {
    const user = await this.findStaffById(id, shelterId);
    user.customRole = customRole ?? undefined;
    const updated = await this.authUserRepo.save(user);
    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(updated),
    ]);
    return {
      message: customRole
        ? `Role "${customRole}" assigned successfully`
        : "Role removed successfully",
      employee: enriched,
    };
  }

  async softDelete(id: string, shelterId?: string) {
    const user = await this.findStaffById(id, shelterId);
    user.isDeleted = true;
    user.isActive = false;
    user.status = "deleted";
    const updated = await this.authUserRepo.save(user);

    await this.employeeFacilityRepo.delete({ employeId: user.id });

    const [enriched] = await this.enrichWithDepartmentName([
      this.mapAuthUserToEmployee(updated),
    ]);
    return {
      message: "Employee deleted successfully (soft delete)",
      employee: { ...enriched, status: "deleted" },
    };
  }

  private async enrichWithDepartmentName(
    employees: Array<any>,
  ): Promise<Array<any>> {
    if (!employees || employees.length === 0) return [];

    const deptIds = [
      ...new Set(
        employees.map((e) => Number(e.department)).filter((id) => !isNaN(id)),
      ),
    ];
    if (deptIds.length === 0)
      return employees.map((e) => ({
        ...e,
        departmentId: e.department ?? null,
        departmentName: null,
      }));

    const departments = await this.departmentRepo
      .createQueryBuilder("d")
      .select(["d.departmentId", "d.name"])
      .where("d.departmentId IN (:...ids)", { ids: deptIds })
      .getMany();

    const deptMap = new Map<number, string>(
      departments.map((d) => [d.departmentId as number, d.name]),
    );
    return employees.map((e) => {
      const deptId =
        e.department !== undefined ? Number(e.department) : undefined;
      return {
        ...e,
        departmentId: deptId ?? null,
        departmentName:
          deptId && !isNaN(deptId) ? (deptMap.get(deptId) ?? null) : null,
      };
    });
  }
}
