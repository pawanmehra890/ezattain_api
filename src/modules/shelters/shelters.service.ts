import {
  Injectable,
  Logger,
  ConflictException,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, Not } from "typeorm";
import * as bcrypt from "bcrypt";
import { Shelter } from "./entities/shelter.entity";
import { CreateShelterDto } from "./dto/create-shelter.dto";
import { UpdateShelterCredentialsDto } from "./dto/update-shelter-credentials.dto";
import { UpdateShelterProfileDto } from "./dto/update-shelter-profile.dto";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { EmailService } from "../email/email.service";
import { PlanLimitsService } from "../member-plans/plan-limits.service";
import { AdminNotificationsService } from "../admin-notifications/admin-notifications.service";

@Injectable()
export class SheltersService {
  private readonly logger = new Logger(SheltersService.name);

  constructor(
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(AuthUser) private authUserRepo: Repository<AuthUser>,
    private readonly emailService: EmailService,
    private readonly planLimitsService: PlanLimitsService,
    private readonly adminNotificationsService: AdminNotificationsService,
  ) {}

  private normalizeCountryCode(countryCode?: string): string {
    const raw = (countryCode || "+1").trim();
    if (!raw) return "+1";
    return raw.startsWith("+") ? raw : `+${raw.replace(/\D/g, "")}`;
  }

  private normalizeLocalPhone(phone?: string, countryCode?: string): string {
    let digits = (phone || "").replace(/\D/g, "");
    const codeDigits = this.normalizeCountryCode(countryCode).replace(
      /\D/g,
      "",
    );
    if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
      digits = digits.slice(codeDigits.length);
    }
    return digits;
  }

  private normalizePhoneFields(
    phone?: string,
    countryCode?: string,
  ): { phone: string; countryCode: string } {
    const normalizedCountryCode = this.normalizeCountryCode(countryCode);
    const normalizedPhone = this.normalizeLocalPhone(
      phone,
      normalizedCountryCode,
    );
    return { phone: normalizedPhone, countryCode: normalizedCountryCode };
  }

  private static readonly CODE_START = 101;

  private hasIntegrationCredentials(
    shelter: Pick<Shelter, "token" | "customerId">,
  ): boolean {
    return !!(shelter.token?.trim() && shelter.customerId?.toString().trim());
  }

  /** Next facility code: global max numeric code in shelters table + 1 (starts at 101). */
  private async generateNextShelterCode(
    excludeShelterId?: string,
  ): Promise<string> {
    const qb = this.shelterRepo
      .createQueryBuilder("s")
      .select("MAX(CAST(s.code AS INTEGER))", "maxCode")
      .where("s.code IS NOT NULL")
      .andWhere("TRIM(s.code) <> ''")
      .andWhere("s.code ~ '^[0-9]+$'");

    if (excludeShelterId) {
      qb.andWhere("s.id != :excludeShelterId", { excludeShelterId });
    }

    const row = await qb.getRawOne<{ maxCode: string | null }>();
    const maxParsed =
      row?.maxCode != null ? parseInt(String(row.maxCode), 10) : NaN;
    const max = Number.isNaN(maxParsed)
      ? SheltersService.CODE_START - 1
      : maxParsed;

    const next = Math.max(max, SheltersService.CODE_START - 1) + 1;
    if (next > 9999) {
      throw new ConflictException(
        "No available facility codes. Contact support.",
      );
    }
    return String(next);
  }

  /** Set code when admin first configures token + customerId; leave null until then. */
  private async assignShelterCodeIfNeeded(shelter: Shelter): Promise<void> {
    if (shelter.code?.trim()) return;
    if (!this.hasIntegrationCredentials(shelter)) return;

    shelter.code = await this.generateNextShelterCode(shelter.id);
    this.logger.log(
      `[ASSIGN CODE] Shelter ${shelter.id} assigned code ${shelter.code}`,
    );
  }

  async create(
    createShelterDto: CreateShelterDto,
    options?: { actorRole?: string },
  ) {
    try {
      this.logger.log(
        `[CREATE SHELTER] Starting - Request data: ${JSON.stringify(createShelterDto)}`,
      );

      if (createShelterDto.id) {
        this.logger.log(
          `[CREATE SHELTER] Update mode - ID: ${createShelterDto.id}`,
        );
        const shelter = await this.shelterRepo.findOne({
          where: { id: createShelterDto.id },
        });
        if (!shelter)
          throw new NotFoundException(
            `Shelter with ID ${createShelterDto.id} not found`,
          );

        if (createShelterDto.name && createShelterDto.name !== shelter.name) {
          const existing = await this.shelterRepo.findOne({
            where: { name: createShelterDto.name },
          });
          if (existing)
            throw new ConflictException(
              `Shelter with name ${createShelterDto.name} already exists`,
            );
        }
        if (
          createShelterDto.dhsid &&
          createShelterDto.dhsid !== shelter.dhsid
        ) {
          const existing = await this.shelterRepo.findOne({
            where: { dhsid: createShelterDto.dhsid },
          });
          if (existing)
            throw new ConflictException(
              `Shelter with DHSID ${createShelterDto.dhsid} already exists`,
            );
        }
        if (
          createShelterDto.token &&
          createShelterDto.token !== shelter.token
        ) {
          const existing = await this.shelterRepo.findOne({
            where: { token: createShelterDto.token },
          });
          if (existing && existing.id !== shelter.id)
            throw new ConflictException(
              `This API token is already assigned to shelter "${existing.name}"`,
            );
        }
        if (
          createShelterDto.customerId &&
          createShelterDto.customerId !== shelter.customerId
        ) {
          const existing = await this.shelterRepo.findOne({
            where: { customerId: createShelterDto.customerId },
          });
          if (existing && existing.id !== shelter.id)
            throw new ConflictException(
              `This customer ID is already assigned to shelter "${existing.name}"`,
            );
        }

        const fields = [
          "name",
          "address",
          "city",
          "phone",
          "countryCode",
          "state",
          "country",
          "token",
          "customerId",
          "isActive",
          "dhsid",
          "zipCode",
          "billingEmail",
          "organisationId",
          "companyId",
        ] as const;
        for (const f of fields) {
          if (createShelterDto[f] !== undefined)
            (shelter as any)[f] = createShelterDto[f];
        }
        if (
          createShelterDto.phone !== undefined ||
          createShelterDto.countryCode !== undefined
        ) {
          const normalized = this.normalizePhoneFields(
            createShelterDto.phone ?? shelter.phone,
            createShelterDto.countryCode ?? shelter.countryCode,
          );
          shelter.phone = normalized.phone;
          shelter.countryCode = normalized.countryCode;
        }
        if (createShelterDto.attendance_timezone !== undefined)
          shelter.attendanceTimezone = createShelterDto.attendance_timezone;
        await this.assignShelterCodeIfNeeded(shelter);
        const updated = await this.shelterRepo.save(shelter);
        const { password, ...rest } = updated;
        return {
          message: "Facility has been updated successfully",
          shelter: rest,
        };
      }

      if (!createShelterDto.name)
        throw new BadRequestException(
          "Name is required when creating a new shelter",
        );

      const existingName = await this.shelterRepo.findOne({
        where: { name: createShelterDto.name },
      });
      if (existingName)
        throw new ConflictException(
          `Shelter with name ${createShelterDto.name} already exists`,
        );

      if (createShelterDto.dhsid) {
        const existingDhsid = await this.shelterRepo.findOne({
          where: { dhsid: createShelterDto.dhsid },
        });
        if (existingDhsid)
          throw new ConflictException(
            `Shelter with DHSID ${createShelterDto.dhsid} already exists`,
          );
      }
      if (createShelterDto.token) {
        const existingToken = await this.shelterRepo.findOne({
          where: { token: createShelterDto.token },
        });
        if (existingToken)
          throw new ConflictException(
            `This API token is already assigned to shelter "${existingToken.name}"`,
          );
      }
      if (createShelterDto.customerId) {
        const existingCustomer = await this.shelterRepo.findOne({
          where: { customerId: createShelterDto.customerId },
        });
        if (existingCustomer)
          throw new ConflictException(
            `This customer ID is already assigned to shelter "${existingCustomer.name}"`,
          );
      }

      if (createShelterDto.companyId) {
        await this.planLimitsService.assertCanAdd(
          createShelterDto.companyId,
          "facilities",
        );
      }

      const shelterData: Partial<Shelter> = {
        name: createShelterDto.name,
        role: "shelter",
        isActive: createShelterDto.isActive ?? true,
      };
      const optionalFields = [
        "address",
        "city",
        "phone",
        "countryCode",
        "state",
        "country",
        "token",
        "customerId",
        "dhsid",
        "zipCode",
        "billingEmail",
        "organisationId",
        "companyId",
      ] as const;
      for (const f of optionalFields) {
        if (createShelterDto[f] != null)
          (shelterData as any)[f] = createShelterDto[f];
      }
      if (
        createShelterDto.phone != null ||
        createShelterDto.countryCode != null
      ) {
        const normalized = this.normalizePhoneFields(
          createShelterDto.phone,
          createShelterDto.countryCode,
        );
        shelterData.phone = normalized.phone;
        shelterData.countryCode = normalized.countryCode;
      }
      if (createShelterDto.attendance_timezone != null)
        shelterData.attendanceTimezone = createShelterDto.attendance_timezone;

      const shelter = this.shelterRepo.create(shelterData);
      await this.assignShelterCodeIfNeeded(shelter);
      const saved = await this.shelterRepo.save(shelter);
      this.logger.log(
        `[CREATE SHELTER] Created: ${saved.name}${saved.code ? ` (${saved.code})` : ""} - ID: ${saved.id}`,
      );

      if (options?.actorRole === "company" && saved.companyId) {
        await this.adminNotificationsService.notifyFacilityCreated(saved);
      }

      return {
        message:
          "Facility has been created successfully. Use the update credentials API to set email and password.",
        shelter: saved,
      };
    } catch (error: any) {
      this.logger.error(
        `[CREATE SHELTER] ERROR: ${error.message}`,
        error.stack,
      );
      if (
        error instanceof NotFoundException ||
        error instanceof ConflictException ||
        error instanceof BadRequestException
      )
        throw error;
      throw error;
    }
  }

  async updateCredentials(
    id: string,
    updateCredentialsDto: UpdateShelterCredentialsDto,
  ) {
    const shelter = await this.shelterRepo.findOne({ where: { id } });
    if (!shelter)
      throw new NotFoundException(`Shelter with ID ${id} not found`);

    if (shelter.email !== updateCredentialsDto.email) {
      const existing = await this.authUserRepo.findOne({
        where: { email: updateCredentialsDto.email },
      });
      if (existing)
        throw new ConflictException(
          `User with email ${updateCredentialsDto.email} already exists`,
        );
    }

    const hashedPassword = await bcrypt.hash(updateCredentialsDto.password, 10);
    let authUser = shelter.email
      ? await this.authUserRepo.findOne({ where: { email: shelter.email } })
      : null;

    if (authUser) {
      authUser.email = updateCredentialsDto.email;
      authUser.password = hashedPassword;
      authUser.role = "shelter";
      authUser.isActive = true;
      authUser = await this.authUserRepo.save(authUser);
    } else {
      authUser = await this.authUserRepo.save(
        this.authUserRepo.create({
          email: updateCredentialsDto.email,
          password: hashedPassword,
          role: "shelter",
          isActive: true,
        }),
      );
    }

    // Capture state BEFORE mutating the entity
    const isNewAccount = !shelter.email;
    const emailChanged =
      !!shelter.email && updateCredentialsDto.email !== shelter.email;

    shelter.email = updateCredentialsDto.email;
    shelter.password = hashedPassword;
    const updated = await this.shelterRepo.save(shelter);
    const { password, ...shelterWithoutPassword } = updated;

    const shelterName = updated.name || "Shelter";
    if (isNewAccount) {
      this.emailService
        .sendAccountCredentialsEmail(
          updateCredentialsDto.email,
          shelterName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          "created",
          "shelter",
        )
        .catch((err) =>
          this.logger.error(`Failed to send creation email: ${err.message}`),
        );
    } else if (emailChanged) {
      this.emailService
        .sendAccountCredentialsEmail(
          updateCredentialsDto.email,
          shelterName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          "updated",
          "shelter",
        )
        .catch((err) =>
          this.logger.error(`Failed to send update email: ${err.message}`),
        );
    } else {
      this.emailService
        .sendPasswordUpdateEmail(
          updateCredentialsDto.email,
          shelterName,
          updateCredentialsDto.email,
          updateCredentialsDto.password,
          "shelter",
        )
        .catch((err) =>
          this.logger.error(
            `Failed to send password update email: ${err.message}`,
          ),
        );
    }

    return {
      message: "Facility credentials have been updated successfully",
      shelter: shelterWithoutPassword,
      authUser: {
        email: authUser.email,
        role: authUser.role,
        isActive: authUser.isActive,
      },
    };
  }

  async findAll(
    search?: string,
    organisationId?: string,
    page = 1,
    limit = 10,
    noPagination = false,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
    companyId?: string,
    requireCredentials = false,
  ) {
    const qb = this.shelterRepo
      .createQueryBuilder("s")
      .leftJoin("auth_users", "au", "au.id = s.company_id")
      .select([
        "s.id",
        "s.name",
        "s.code",
        "s.address",
        "s.city",
        "s.phone",
        "s.state",
        "s.country",
        "s.token",
        "s.customerId",
        "s.email",
        "s.role",
        "s.isActive",
        "s.isDeleted",
        "s.logo",
        "s.profileLogo",
        "s.fromEmail",
        "s.fromName",
        "s.dhsid",
        "s.zipCode",
        "s.billingEmail",
        "s.organisationId",
        "s.companyId",
        "s.firstName",
        "s.lastName",
        "s.mobileNumber",
        "s.createdAt",
        "s.updatedAt",
      ])
      .addSelect("CONCAT(au.firstName, ' ', au.lastName)", "companyName");
    if (search?.trim()) {
      const s = `%${search.trim()}%`;
      qb.where(
        "(s.name ILIKE :s OR s.code ILIKE :s OR s.city ILIKE :s OR s.state ILIKE :s OR s.phone ILIKE :s OR s.dhsid ILIKE :s OR s.zipCode ILIKE :s OR s.email ILIKE :s OR CONCAT(au.firstName, ' ', au.lastName) ILIKE :s)",
        { s },
      );
    }
    if (organisationId?.trim())
      qb.andWhere("s.organisationId = :organisationId", {
        organisationId: organisationId.trim(),
      });
    if (companyId?.trim())
      qb.andWhere("s.companyId = :companyId", { companyId: companyId.trim() });
    qb.andWhere("s.isDeleted = :isDeleted", { isDeleted: false });

    // When requireCredentials=true, only return shelters that have both token and
    // customerId configured — these are the only ones usable for attendance/employee
    // operations. Used by header dropdowns and facility pickers.
    if (requireCredentials) {
      qb.andWhere("s.token IS NOT NULL")
        .andWhere("s.token != ''")
        .andWhere("s.customerId IS NOT NULL")
        .andWhere("s.customerId != ''");
    }

    const SHELTER_SORT_COLS: Record<string, string> = {
      name: "s.name",
      code: "s.code",
      city: "s.city",
      state: "s.state",
      createdAt: "s.createdAt",
      dhsid: "s.dhsid",
    };
    const sortCol = SHELTER_SORT_COLS[sortBy || ""] || "s.createdAt";
    const mapShelter = (s: any, rawRow?: any) => ({
      ...s,
      companyName: rawRow?.companyName || null,
      status: s.isDeleted ? "deleted" : s.isActive ? "active" : "inactive",
    });

    if (noPagination) {
      const { entities, raw } = await qb
        .orderBy(sortCol, sortOrder)
        .getRawAndEntities();
      return entities.map((e) =>
        mapShelter(
          e,
          raw.find((r) => r.s_id === e.id),
        ),
      );
    }

    const total = await qb.getCount();
    const { entities, raw } = await qb
      .orderBy(sortCol, sortOrder)
      .skip((page - 1) * limit)
      .take(limit)
      .getRawAndEntities();
    const data = entities.map((e) =>
      mapShelter(
        e,
        raw.find((r) => r.s_id === e.id),
      ),
    );

    return { data, total, page, limit };
  }

  /**
   * List facilities assigned to a staff user via the employee_facilities mapping
   * (employe_id = the logged-in staff's auth user id). Returns a flat array shaped
   * like findAll(noPagination) so header dropdowns can consume it directly.
   */
  async findStaffFacilities(userId: string, requireCredentials = false) {
    const qb = this.shelterRepo
      .createQueryBuilder("s")
      .leftJoin("auth_users", "au", "au.id = s.company_id")
      .select([
        "s.id",
        "s.name",
        "s.code",
        "s.address",
        "s.city",
        "s.phone",
        "s.state",
        "s.country",
        "s.token",
        "s.customerId",
        "s.email",
        "s.role",
        "s.isActive",
        "s.isDeleted",
        "s.logo",
        "s.profileLogo",
        "s.fromEmail",
        "s.fromName",
        "s.dhsid",
        "s.zipCode",
        "s.billingEmail",
        "s.organisationId",
        "s.companyId",
        "s.firstName",
        "s.lastName",
        "s.mobileNumber",
        "s.createdAt",
        "s.updatedAt",
      ])
      .addSelect("CONCAT(au.firstName, ' ', au.lastName)", "companyName")
      .where("s.isDeleted = :isDeleted", { isDeleted: false })
      .andWhere(
        "s.id IN (SELECT ef.facility_id FROM employee_facilities ef WHERE ef.employe_id = :userId)",
        { userId },
      );

    if (requireCredentials) {
      qb.andWhere("s.token IS NOT NULL")
        .andWhere("s.token != ''")
        .andWhere("s.customerId IS NOT NULL")
        .andWhere("s.customerId != ''");
    }

    const { entities, raw } = await qb
      .orderBy("s.name", "ASC")
      .getRawAndEntities();
    return entities.map((e: any) => ({
      ...e,
      companyName: raw.find((r) => r.s_id === e.id)?.companyName || null,
      status: e.isDeleted ? "deleted" : e.isActive ? "active" : "inactive",
    }));
  }

  async findOne(id: string) {
    const shelter = await this.shelterRepo
      .createQueryBuilder("s")
      .select([
        "s.id",
        "s.name",
        "s.code",
        "s.address",
        "s.city",
        "s.phone",
        "s.state",
        "s.isActive",
        "s.isDeleted",
        "s.logo",
        "s.profileLogo",
        "s.dhsid",
        "s.zipCode",
        "s.billingEmail",
        "s.organisationId",
        "s.createdAt",
        "s.updatedAt",
      ])
      .where("s.id = :id", { id })
      .getOne();
    if (!shelter) return null;
    return {
      ...shelter,
      status: (shelter as any).isDeleted
        ? "deleted"
        : (shelter as any).isActive
          ? "active"
          : "inactive",
    };
  }

  async findByCode(code: string) {
    return this.shelterRepo
      .createQueryBuilder("s")
      .select(["s.id", "s.name", "s.code", "s.email", "s.isActive", "s.logo"])
      .where("s.code = :code", { code })
      .getOne();
  }

  async checkCodeAvailability(
    code: string,
    excludeId?: string,
  ): Promise<{ available: boolean; conflictName?: string }> {
    const qb = this.shelterRepo
      .createQueryBuilder("s")
      .select(["s.id", "s.name", "s.code"])
      .where("s.code = :code", { code })
      .andWhere("s.isDeleted = :isDeleted", { isDeleted: false });
    if (excludeId) {
      qb.andWhere("s.id != :excludeId", { excludeId });
    }
    const existing = await qb.getOne();
    if (existing) {
      return { available: false, conflictName: existing.name };
    }
    return { available: true };
  }

  async findByEmail(email: string) {
    return this.shelterRepo
      .createQueryBuilder("s")
      .select([
        "s.id",
        "s.name",
        "s.email",
        "s.role",
        "s.isActive",
        "s.shelterId",
      ])
      .where("s.email = :email", { email })
      .getOne();
  }

  async getShelterData(email: string) {
    const shelter = await this.shelterRepo.findOne({
      where: { email, role: "shelter" },
    });
    if (!shelter) throw new NotFoundException("Shelter not found");
    if (!shelter.isActive || shelter.isDeleted)
      throw new BadRequestException("Shelter account is inactive or deleted");
    const organisationName: string | null = null;
    // organisationId is stored as string — fetch org name if needed via repo
    return { ...shelter, organisationName };
  }

  async updateShelterProfile(
    email: string,
    updateProfileDto: UpdateShelterProfileDto,
  ) {
    const shelter = await this.shelterRepo.findOne({
      where: { email, role: "shelter" },
    });
    if (!shelter) throw new NotFoundException("Shelter not found");
    if (!shelter.isActive || shelter.isDeleted)
      throw new BadRequestException("Shelter account is inactive or deleted");

    if (updateProfileDto.email && updateProfileDto.email !== shelter.email) {
      const existingShelter = await this.shelterRepo.findOne({
        where: { email: updateProfileDto.email },
      });
      if (existingShelter && existingShelter.id !== shelter.id)
        throw new ConflictException(
          `Shelter with email ${updateProfileDto.email} already exists`,
        );
      const existingAuth = await this.authUserRepo.findOne({
        where: { email: updateProfileDto.email },
      });
      if (existingAuth)
        throw new ConflictException(
          `User with email ${updateProfileDto.email} already exists`,
        );
    }
    if (updateProfileDto.dhsid && updateProfileDto.dhsid !== shelter.dhsid) {
      const existingShelter = await this.shelterRepo.findOne({
        where: { dhsid: updateProfileDto.dhsid },
      });
      if (existingShelter && existingShelter.id !== shelter.id)
        throw new ConflictException(
          `Shelter with dhsid ${updateProfileDto.dhsid} already exists`,
        );
    }

    if (
      updateProfileDto.phone !== undefined ||
      updateProfileDto.countryCode !== undefined
    ) {
      const normalized = this.normalizePhoneFields(
        updateProfileDto.phone ?? shelter.phone,
        updateProfileDto.countryCode ?? shelter.countryCode,
      );
      updateProfileDto.phone = normalized.phone;
      updateProfileDto.countryCode = normalized.countryCode;
    }
    if (
      updateProfileDto.mobileNumber !== undefined ||
      updateProfileDto.mobileCountryCode !== undefined
    ) {
      const normalized = this.normalizePhoneFields(
        updateProfileDto.mobileNumber ?? shelter.mobileNumber,
        updateProfileDto.mobileCountryCode ?? shelter.mobileCountryCode,
      );
      updateProfileDto.mobileNumber = normalized.phone;
      updateProfileDto.mobileCountryCode = normalized.countryCode;
    }

    const fields = [
      "name",
      "address",
      "city",
      "phone",
      "countryCode",
      "state",
      "country",
      "zipCode",
      "email",
      "billingEmail",
      "token",
      "customerId",
      "dhsid",
      "organisationId",
      "profileLogo",
      "fromEmail",
      "fromName",
      "firstName",
      "lastName",
      "mobileNumber",
      "mobileCountryCode",
      "timezone",
    ] as const;
    for (const f of fields) {
      if (updateProfileDto[f] !== undefined)
        (shelter as any)[f] = updateProfileDto[f];
    }
    if (updateProfileDto.attendance_timezone !== undefined)
      shelter.attendanceTimezone = updateProfileDto.attendance_timezone;
    await this.assignShelterCodeIfNeeded(shelter);

    if (updateProfileDto.password) {
      if (!updateProfileDto.currentPassword)
        throw new BadRequestException(
          "Current password is required when updating password",
        );
      const isValid = await bcrypt.compare(
        updateProfileDto.currentPassword,
        shelter.password || "",
      );
      if (!isValid) {
        const authUser = await this.authUserRepo.findOne({ where: { email } });
        if (
          !authUser ||
          !(await bcrypt.compare(
            updateProfileDto.currentPassword,
            authUser.password,
          ))
        )
          throw new UnauthorizedException("Current password is incorrect");
      }
      const hashed = await bcrypt.hash(updateProfileDto.password, 10);
      shelter.password = hashed;
      const authUser = await this.authUserRepo.findOne({ where: { email } });
      if (authUser) {
        authUser.password = hashed;
        await this.authUserRepo.save(authUser);
      }
    }

    const updated = await this.shelterRepo.save(shelter);
    if (updateProfileDto.email && updateProfileDto.email !== email) {
      const authUser = await this.authUserRepo.findOne({ where: { email } });
      if (authUser) {
        authUser.email = updateProfileDto.email;
        await this.authUserRepo.save(authUser);
      }
    }

    const { password, ...result } = updated;
    return {
      message: "Facility profile has been updated successfully",
      shelter: result,
    };
  }

  async softDelete(id: string, companyId?: string) {
    const shelter = await this.shelterRepo.findOne({ where: { id } });
    if (!shelter)
      throw new NotFoundException(`Shelter with ID ${id} not found`);
    if (shelter.isDeleted) {
      return {
        message: "Facility has been deleted successfully",
        shelter: { ...shelter, password: undefined },
      };
    }
    if (companyId && shelter.companyId !== companyId) {
      throw new ForbiddenException("You can only delete your own facilities");
    }
    shelter.isDeleted = true;
    shelter.isActive = false;
    const updated = await this.shelterRepo.save(shelter);
    if (shelter.email) {
      await this.authUserRepo.update(
        { email: shelter.email, role: "shelter" },
        { isActive: false },
      );
    }
    const { password, ...result } = updated;
    return {
      message: "Facility has been deleted successfully",
      shelter: result,
    };
  }
}
