import {
  Injectable,
  Logger,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { HttpService } from "@nestjs/axios";
import { ConfigService } from "@nestjs/config";
import { firstValueFrom } from "rxjs";
import * as XLSX from "xlsx";
import { StaffUser } from "./entities/user.entity";
import { CreateUserDto } from "./dto/create-user.dto";
import { BulkCreateUserDto } from "./dto/bulk-create-user.dto";
import { AddUserDto } from "./dto/add-user.dto";
import { RemoveUserDto } from "./dto/remove-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UsersUploadExcelDto } from "./dto/upload-excel.dto";
import { formatFullPersonName } from "../../common/utils/name.utils";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { CheckInCheckOut } from "../check-in-check-out/entities/check-in-check-out.entity";
import { Client } from "../clients/entities/client.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { ApiSyncLog } from "../../common/entities/api-sync-log.entity";
import { trimResponseBody } from "../../common/services/yunatt-logger.service";
import {
  CompanyListScope,
  JwtUserLike,
  applyCompanyScopeToQueryBuilder,
  buildShelterCompanyIdMap,
  enrichWithCompanyIdFromShelter,
  resolveCompanyIdForInsert,
  withCompanyId,
} from "../../common/utils/company-scope.utils";
import { UsersClientVerificationService } from "./users-client-verification.service";
import { PlanLimitsService } from "../member-plans/plan-limits.service";

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly RATE_LIMIT_MS = 5 * 60 * 1000;
  private static readonly ENROLL_ID_START = 101;

  constructor(
    @InjectRepository(StaffUser) private userRepo: Repository<StaffUser>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(BedAssignmentHistory)
    private bedHistoryRepo: Repository<BedAssignmentHistory>,
    @InjectRepository(CheckInCheckOut)
    private checkInCheckOutRepo: Repository<CheckInCheckOut>,
    @InjectRepository(Client) private clientRepo: Repository<Client>,
    @InjectRepository(Attendance)
    private attendanceRepo: Repository<Attendance>,
    @InjectRepository(ApiSyncLog)
    private apiSyncLogRepo: Repository<ApiSyncLog>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly clientVerification: UsersClientVerificationService,
    private readonly planLimitsService: PlanLimitsService,
  ) {}

  private normalizeEmail(email?: string): string {
    return (email || "").trim().toLowerCase();
  }

  private isYunattEnrollIdAlreadyExists(msg?: string): boolean {
    const m = (msg || "").toLowerCase();
    if (m.includes("department")) return false;
    return (
      (m.includes("enroll") && m.includes("exist")) ||
      (m.includes("user") && m.includes("exist")) ||
      m.includes("already exist")
    );
  }

  private buildLocalUserData(
    addUserDto: AddUserDto,
    shelterId: string,
    customerId: string,
    employeeId: string | undefined,
    resolvedCompanyId: string | undefined,
    normalizedCaresId: string | undefined,
  ): Partial<StaffUser> {
    return {
      staffUserId: addUserDto.enrollId,
      enrollId: addUserDto.enrollId!.toString(),
      staffNumber: addUserDto.staffNumber,
      name: addUserDto.name,
      departmentId: addUserDto.departmentId,
      punchPwd: addUserDto.punchPwd,
      phone: addUserDto.phone,
      countryCode: addUserDto.countryCode,
      email: addUserDto.email,
      icCard: normalizedCaresId,
      sex:
        addUserDto.gender === "Male"
          ? "0"
          : addUserDto.gender === "Female"
            ? "1"
            : addUserDto.gender,
      customerId: parseInt(customerId, 10),
      shelterId,
      createdByEmployeeId: employeeId,
      isEmailVerified: false,
      isActive: true,
      ...(resolvedCompanyId ? { companyId: resolvedCompanyId } : {}),
    };
  }

  private formatFullPhone(phone?: string, countryCode?: string): string {
    const normalized = this.clientVerification.normalizePhoneFields(
      phone,
      countryCode,
    );
    return `${normalized.countryCode}${normalized.phone}`;
  }

  private async findActiveClientConflict(
    field: "email" | "phone" | "caresId",
    value: string,
    companyId: string | undefined,
    shelterId: string,
    countryCode?: string,
    excludeUserId?: string,
  ): Promise<StaffUser | null> {
    const trimmed = value?.trim();
    if (!trimmed) return null;

    const qb = this.userRepo
      .createQueryBuilder("u")
      .where("(u.is_active IS NULL OR u.is_active = true)");

    if (companyId) {
      qb.andWhere("u.companyId = :companyId", { companyId });
    } else {
      qb.andWhere("u.shelterId = :shelterId", { shelterId });
    }

    if (excludeUserId) {
      qb.andWhere("u.id != :excludeUserId", { excludeUserId });
    }

    if (field === "email") {
      qb.andWhere("LOWER(TRIM(u.email)) = LOWER(TRIM(:email))", {
        email: trimmed,
      });
    } else if (field === "phone") {
      const normalized = this.clientVerification.normalizePhoneFields(
        trimmed,
        countryCode,
      );
      qb.andWhere("u.phone = :phone", { phone: normalized.phone });
      qb.andWhere("u.countryCode = :countryCode", {
        countryCode: normalized.countryCode,
      });
    } else {
      qb.andWhere("u.icCard = :caresId", { caresId: trimmed });
    }

    return qb.getOne();
  }

  private async assertUniqueAmongActiveClients(params: {
    companyId?: string;
    shelterId: string;
    email?: string;
    phone?: string;
    countryCode?: string;
    caresId?: string;
    excludeUserId?: string;
  }) {
    const {
      companyId,
      shelterId,
      email,
      phone,
      countryCode,
      caresId,
      excludeUserId,
    } = params;

    if (email?.trim()) {
      const dup = await this.findActiveClientConflict(
        "email",
        email,
        companyId,
        shelterId,
        countryCode,
        excludeUserId,
      );
      if (dup) {
        throw new ConflictException(
          `An active client with email ${email.trim()} already exists`,
        );
      }
    }

    if (phone?.trim()) {
      const dup = await this.findActiveClientConflict(
        "phone",
        phone,
        companyId,
        shelterId,
        countryCode,
        excludeUserId,
      );
      if (dup) {
        throw new ConflictException(
          `An active client with phone ${this.formatFullPhone(phone, countryCode)} already exists`,
        );
      }
    }

    const normalizedCaresId = caresId?.trim();
    if (normalizedCaresId) {
      const dup = await this.findActiveClientConflict(
        "caresId",
        normalizedCaresId,
        companyId,
        shelterId,
        countryCode,
        excludeUserId,
      );
      if (dup) {
        throw new ConflictException(
          `An active client with CARES ID ${normalizedCaresId} already exists`,
        );
      }
    }
  }

  private async resolveAddUserContext(
    addUserDto: AddUserDto,
    shelterId: string,
    user?: JwtUserLike,
    companyId?: string,
    options?: { skipAutoIds?: boolean },
  ) {
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
    });
    if (!shelter)
      throw new BadRequestException(`Shelter ${shelterId} not found`);

    const resolvedCompanyId =
      companyId ||
      (await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId)) ||
      shelter.companyId ||
      undefined;

    if (!options?.skipAutoIds) {
      if (addUserDto.enrollId == null) {
        if (!resolvedCompanyId) {
          throw new BadRequestException(
            "Company is required to auto-assign Enroll ID",
          );
        }
        addUserDto.enrollId =
          await this.getNextEnrollIdForCompany(resolvedCompanyId);
      }

      if (!addUserDto.staffNumber?.trim()) {
        const facilityCode = shelter.code?.trim();
        if (!facilityCode) {
          throw new BadRequestException(
            "Facility must have a code assigned before adding clients",
          );
        }
        addUserDto.staffNumber = `${facilityCode}${addUserDto.enrollId}`;
      }
    } else if (!shelter.code?.trim()) {
      throw new BadRequestException(
        "Facility must have a code assigned before adding clients",
      );
    }

    if (!resolvedCompanyId) {
      throw new BadRequestException(
        "Company is required for client validation",
      );
    }

    // Phone is optional. Normalize only when provided.
    if (addUserDto.phone?.trim()) {
      const normalizedPhone = this.clientVerification.normalizePhoneFields(
        addUserDto.phone,
        addUserDto.countryCode,
      );
      addUserDto.phone = normalizedPhone.phone;
      addUserDto.countryCode = normalizedPhone.countryCode;
    }

    const normalizedCaresId = addUserDto.caresId?.trim() || undefined;

    await this.assertUniqueAmongActiveClients({
      companyId: resolvedCompanyId,
      shelterId,
      email: addUserDto.email,
      phone: addUserDto.phone,
      countryCode: addUserDto.countryCode,
      caresId: normalizedCaresId,
    });

    return { shelter, resolvedCompanyId, normalizedCaresId };
  }

  async validateClientForAdd(
    addUserDto: AddUserDto,
    shelterId: string,
    user?: JwtUserLike,
    companyId?: string,
  ) {
    if (!addUserDto.name?.trim())
      throw new BadRequestException("Client name is required");
    if (!addUserDto.departmentId)
      throw new BadRequestException("Department is required");
    if (!addUserDto.punchPwd?.trim())
      throw new BadRequestException("Punch password is required");

    await this.resolveAddUserContext(addUserDto, shelterId, user, companyId, {
      skipAutoIds: true,
    });
    return { message: "Validation passed" };
  }

  /**
   * Vacate every bed currently assigned to the given client enrollId and append an
   * `unassigned` row to bed_assignment_history for each one. Safe to call even when
   * the client has no bed assigned.
   */
  private async unassignAllBedsForEnrollId(
    enrollId: number | string,
    shelterId?: string,
    clientName?: string,
  ): Promise<void> {
    const enrollIdNum = parseInt(String(enrollId), 10);
    if (isNaN(enrollIdNum) || enrollIdNum <= 0) return;

    const roomQb = this.roomRepo.createQueryBuilder("r");
    if (shelterId) roomQb.andWhere("r.shelterId = :shelterId", { shelterId });
    const rooms = await roomQb.getMany();

    const roomsToSave: Room[] = [];
    const historyRows: BedAssignmentHistory[] = [];

    for (const room of rooms) {
      let changed = false;
      for (const bed of room.beds || []) {
        const bedEnrollId =
          typeof bed.assignedUserId === "string"
            ? parseInt(bed.assignedUserId, 10)
            : bed.assignedUserId;
        if (bedEnrollId === enrollIdNum) {
          bed.assignedUserId = undefined;
          bed.assignedClientName = undefined;
          bed.status = "vacant";
          changed = true;
          historyRows.push(
            this.bedHistoryRepo.create({
              roomId: room.id,
              roomNumber: room.roomNumber,
              bedNumber: bed.bedNumber,
              enrollId: enrollIdNum,
              clientName,
              action: "unassigned",
              shelterId: room.shelterId,
              notes: "Auto-unassigned on client inactivation",
            }),
          );
        }
      }
      if (changed) roomsToSave.push(room);
    }

    if (roomsToSave.length > 0) {
      await this.roomRepo.save(roomsToSave);
      await this.bedHistoryRepo.save(historyRows);
    }
  }

  async inactivateUser(enrollId: number | string) {
    const enrollIdStr = String(enrollId);
    const user = await this.userRepo
      .createQueryBuilder("u")
      .where('u."enrollId" = :enrollId', { enrollId: enrollIdStr })
      .getOne();

    if (!user)
      throw new NotFoundException(
        `User with enrollId ${enrollIdStr} not found`,
      );
    if (user.isActive === false) {
      throw new BadRequestException(
        "Client is already inactive and cannot be modified",
      );
    }

    // Release any bed assigned to this client before inactivating, recording the
    // change in bed_assignment_history.
    await this.unassignAllBedsForEnrollId(
      enrollIdStr,
      user.shelterId,
      user.name,
    );

    const shelter = user.shelterId
      ? await this.shelterRepo.findOne({ where: { id: user.shelterId } })
      : null;
    const { baseUrl, apiToken, customerId } =
      this.getShelterCredentials(shelter);
    const cusIdValue = parseInt(customerId, 10);
    const deviceEnrollId = Number(user.enrollId) || user.staffUserId;

    if (!isNaN(cusIdValue) && apiToken && deviceEnrollId) {
      const requestBody = {
        apiToken,
        cusId: cusIdValue,
        enrollId: [deviceEnrollId],
      };
      const url = `${baseUrl}/removeUser`;
      const startTime = Date.now();
      try {
        const response = await firstValueFrom(
          this.httpService.post(url, requestBody),
        );
        const endTime = Date.now();
        const success = response.data.result === 200;
        if (!success) {
          this.logger.warn(
            `[inactivateUser] Yunatt removeUser failed for enrollId ${enrollIdStr}: ${response.data.msg}`,
          );
        }
        await this.logSync({
          shelterId: user.shelterId,
          companyId: user.companyId,
          url,
          startTime: new Date(startTime),
          endTime: new Date(endTime),
          durationMs: endTime - startTime,
          status: success ? "SUCCESS" : "FAILURE",
          statusCode: response.data.result,
          errorMessage: success ? undefined : response.data.msg,
          module: "CLIENTS",
          requestPayload: this.redactPayload(requestBody),
          responseBody: trimResponseBody(response.data),
        });
      } catch (e: any) {
        this.logger.warn(
          `[inactivateUser] Yunatt removeUser error for enrollId ${enrollIdStr}: ${e.message}`,
        );
        await this.logSync({
          shelterId: user.shelterId,
          companyId: user.companyId,
          url,
          startTime: new Date(startTime),
          endTime: new Date(),
          durationMs: Date.now() - startTime,
          status: "FAILURE",
          errorMessage: e.message,
          module: "CLIENTS",
          requestPayload: this.redactPayload(requestBody),
        });
      }
    }

    user.isActive = false;
    const updated = await this.userRepo.save(user);
    return { message: "Client inactivated successfully", localUser: updated };
  }

  private async checkRateLimit(
    module: string,
    shelterId?: string,
  ): Promise<void> {
    const qb = this.apiSyncLogRepo
      .createQueryBuilder("log")
      .where("log.module = :module", { module })
      .orderBy("log.createdAt", "DESC")
      .limit(1);
    if (shelterId) qb.andWhere("log.shelterId = :shelterId", { shelterId });
    const lastLog = await qb.getOne();
    if (lastLog) {
      const timeDiff = Date.now() - new Date(lastLog.createdAt).getTime();
      if (timeDiff < this.RATE_LIMIT_MS) {
        const remainingSeconds = Math.ceil(
          (this.RATE_LIMIT_MS - timeDiff) / 1000,
        );
        throw new BadRequestException({
          message: `Previous request in queue, please wait ${Math.ceil(remainingSeconds / 60)} min`,
          error: "Rate Limit",
          remainingSeconds,
          module,
        });
      }
    }
  }

  /** Persist a Yunatt API call to api_sync_logs (apiToken redacted from payload). */
  private async logSync(data: Partial<ApiSyncLog> & { module: string }) {
    try {
      await this.apiSyncLogRepo.save(this.apiSyncLogRepo.create(data));
    } catch (e) {
      this.logger.error(`Failed to save sync log: ${e.message}`);
    }
  }

  /** Shallow-copy a Yunatt request body with the apiToken redacted for logging. */
  private redactPayload(body: Record<string, any>): Record<string, any> {
    return { ...body, apiToken: "[REDACTED]" };
  }

  async create(
    createUserDto: CreateUserDto,
    user?: JwtUserLike,
  ): Promise<StaffUser> {
    const payload = await enrichWithCompanyIdFromShelter(
      this.shelterRepo,
      createUserDto,
      user,
    );
    const existing =
      createUserDto.id != null
        ? await this.userRepo.findOne({
            where: { staffUserId: Number(createUserDto.id) },
          })
        : null;
    if (existing) {
      Object.assign(existing, payload);
      return this.userRepo.save(existing);
    }
    return this.userRepo.save(
      this.userRepo.create(payload as any),
    ) as unknown as Promise<StaffUser>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateUserDto, user?: JwtUserLike) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    if (!bulkCreateDto.rows.length)
      return { message: "No records to process", results };

    const shelterIds = [
      ...new Set(bulkCreateDto.rows.map((r) => r.shelterId).filter(Boolean)),
    ] as string[];
    const shelterCompanyMap = await buildShelterCompanyIdMap(
      this.shelterRepo,
      shelterIds,
    );
    const defaultCompanyId =
      user?.role === "company" && user.userId ? user.userId : undefined;

    const withId = bulkCreateDto.rows.filter((r) => r.id != null);
    const withoutId = bulkCreateDto.rows.filter((r) => r.id == null);

    // Bulk upsert rows that have an id (single SQL statement)
    if (withId.length > 0) {
      try {
        const values = await Promise.all(
          withId.map(async (r) => {
            const enriched = await enrichWithCompanyIdFromShelter(
              this.shelterRepo,
              r,
              user,
              shelterCompanyMap,
            );
            const companyId =
              enriched.companyId ||
              defaultCompanyId ||
              (r.shelterId ? shelterCompanyMap.get(r.shelterId) : undefined);
            return withCompanyId(
              { ...enriched, staffUserId: Number(r.id) },
              companyId,
            );
          }),
        );
        await this.userRepo
          .createQueryBuilder()
          .insert()
          .into("staff_users")
          .values(values as any[])
          .orUpdate(
            [
              "enrollId",
              "staffNumber",
              "name",
              "departmentId",
              "staffStatus",
              "sex",
              "email",
              "phone",
              "mobile",
              "idNumber",
              "icCard",
              "punchPwd",
              "leave",
              "leaveType",
              "leaveDate",
              "photo",
              "customerId",
              "company_id",
            ],
            ["staffUserId"],
          )
          .execute();
        results.updated += withId.length;
      } catch (error) {
        results.errors.push(`Bulk upsert error: ${error.message}`);
      }
    }

    for (const data of withoutId) {
      try {
        const enriched = await enrichWithCompanyIdFromShelter(
          this.shelterRepo,
          data,
          user,
          shelterCompanyMap,
        );
        const companyId =
          enriched.companyId ||
          defaultCompanyId ||
          (data.shelterId ? shelterCompanyMap.get(data.shelterId) : undefined);
        await this.userRepo.save(
          this.userRepo.create(withCompanyId(enriched, companyId) as any),
        );
        results.created++;
      } catch (e) {
        results.errors.push(`Error inserting record: ${e.message}`);
      }
    }
    return { message: "User records processed successfully", results };
  }

  private applyClientActiveFilter(
    qb: ReturnType<typeof this.userRepo.createQueryBuilder>,
    isActive?: boolean,
  ) {
    if (isActive === false) {
      qb.andWhere("u.is_active = false");
    } else {
      qb.andWhere("(u.is_active IS NULL OR u.is_active = true)");
    }
  }

  private async buildSearchEnrollIds(
    search: string,
    shelterId?: string,
  ): Promise<number[]> {
    const roomQb = this.roomRepo.createQueryBuilder("r");
    if (shelterId) roomQb.andWhere("r.shelterId = :shelterId", { shelterId });
    const rooms = await roomQb.getMany();
    const enrollIds: number[] = [];
    rooms.forEach((r) =>
      (r.beds || []).forEach((b: any) => {
        if (
          b.assignedUserId &&
          r.roomNumber?.toLowerCase().includes(search.toLowerCase())
        ) {
          const e =
            typeof b.assignedUserId === "string"
              ? parseInt(b.assignedUserId, 10)
              : b.assignedUserId;
          if (!isNaN(e)) enrollIds.push(e);
        }
      }),
    );
    return enrollIds;
  }

  async findAll(
    scope: CompanyListScope = {},
    clientId?: string,
    mobile?: string,
    roomNumber?: string,
    search?: string,
    page: number = 1,
    limit: number = 50,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
    isActive?: boolean,
  ) {
    const USERS_SORT_COLS: Record<string, string> = {
      name: "u.name",
      enrollId: "u.enrollId",
      staffNumber: "u.staffNumber",
      createdAt: "u.createdAt",
      checkInDate: "u.checkInDate",
    };
    const sortByRoom = sortBy === "roomNumber";
    const sortCol = sortByRoom
      ? "u.createdAt"
      : USERS_SORT_COLS[sortBy || ""] || "u.createdAt";
    const qb = this.userRepo
      .createQueryBuilder("u")
      .orderBy(sortCol, sortByRoom ? "DESC" : sortOrder)
      .skip((page - 1) * limit)
      .take(limit);
    applyCompanyScopeToQueryBuilder(qb, "u", scope);
    this.applyClientActiveFilter(qb, isActive);
    const shelterId = scope.shelterId;
    if (mobile)
      qb.andWhere("(u.phone ILIKE :m OR u.mobile ILIKE :m)", {
        m: `%${mobile}%`,
      });
    if (search) {
      const sn = parseInt(search, 10);
      const enrollIds = await this.buildSearchEnrollIds(search, shelterId);
      const orConditions = [
        "u.name ILIKE :s",
        "u.phone ILIKE :s",
        "u.mobile ILIKE :s",
        "u.email ILIKE :s",
        'u."icCard" ILIKE :s',
      ];
      const params: any = { s: `%${search}%` };
      if (!isNaN(sn)) {
        orConditions.push('u."enrollId" = :sn');
        params.sn = sn;
      }
      if (enrollIds.length) {
        orConditions.push('u."enrollId" IN (:...roomEnrollIds)');
        params.roomEnrollIds = enrollIds;
      }
      qb.andWhere(`(${orConditions.join(" OR ")})`, params);
    }
    const [users, total] = await qb.getManyAndCount();
    let enriched = await this.enrichWithBedInfo(users, roomNumber);
    if (sortByRoom) {
      enriched = enriched.sort((a: any, b: any) => {
        const rA = a.bed?.roomNumber ?? "";
        const rB = b.bed?.roomNumber ?? "";
        const cmp = String(rA).localeCompare(String(rB), undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return sortOrder === "ASC" ? cmp : -cmp;
      });
    }
    const data = await this.enrichWithShelterName(enriched);
    return {
      statusCode: 200,
      message: "Success",
      data,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByShelter(
    shelterId: string,
    clientId?: string,
    mobile?: string,
    roomNumber?: string,
    search?: string,
    page: number = 1,
    limit: number = 50,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
    isActive?: boolean,
  ) {
    const USERS_SORT_COLS: Record<string, string> = {
      name: "u.name",
      enrollId: "u.enrollId",
      staffNumber: "u.staffNumber",
      createdAt: "u.createdAt",
      checkInDate: "u.checkInDate",
    };
    const sortByRoom = sortBy === "roomNumber";
    const sortCol = sortByRoom
      ? "u.createdAt"
      : USERS_SORT_COLS[sortBy || ""] || "u.createdAt";
    const qb = this.userRepo
      .createQueryBuilder("u")
      .where("u.shelterId = :shelterId", { shelterId })
      .orderBy(sortCol, sortByRoom ? "DESC" : sortOrder)
      .skip((page - 1) * limit)
      .take(limit);
    this.applyClientActiveFilter(qb, isActive);
    if (mobile)
      qb.andWhere("(u.phone ILIKE :m OR u.mobile ILIKE :m)", {
        m: `%${mobile}%`,
      });
    if (search) {
      const sn = parseInt(search, 10);
      const enrollIds = await this.buildSearchEnrollIds(search, shelterId);
      const orConditions = [
        "u.name ILIKE :s",
        "u.phone ILIKE :s",
        "u.mobile ILIKE :s",
        "u.email ILIKE :s",
        'u."icCard" ILIKE :s',
      ];
      const params: any = { s: `%${search}%` };
      if (!isNaN(sn)) {
        orConditions.push('u."enrollId" = :sn');
        params.sn = sn;
      }
      if (enrollIds.length) {
        orConditions.push('u."enrollId" IN (:...roomEnrollIds)');
        params.roomEnrollIds = enrollIds;
      }
      qb.andWhere(`(${orConditions.join(" OR ")})`, params);
    }
    const [users, total] = await qb.getManyAndCount();
    let enriched = await this.enrichWithBedInfo(users, roomNumber);
    if (sortByRoom) {
      enriched = enriched.sort((a: any, b: any) => {
        const rA = a.bed?.roomNumber ?? "";
        const rB = b.bed?.roomNumber ?? "";
        const cmp = String(rA).localeCompare(String(rB), undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return sortOrder === "ASC" ? cmp : -cmp;
      });
    }
    const data = await this.enrichWithShelterName(enriched);
    return {
      statusCode: 200,
      message: "Success",
      data,
      pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByEmployee(
    employeeId: string,
    shelterId: string,
    clientId?: string,
    mobile?: string,
    roomNumber?: string,
    search?: string,
    page: number = 1,
    limit: number = 50,
  ) {
    const qb = this.userRepo
      .createQueryBuilder("u")
      .where(
        "u.createdByEmployeeId = :employeeId AND u.shelterId = :shelterId",
        { employeeId, shelterId },
      )
      .orderBy("u.name", "ASC");
    if (mobile)
      qb.andWhere("(u.phone ILIKE :m OR u.mobile ILIKE :m)", {
        m: `%${mobile}%`,
      });
    if (search) {
      const sn = parseInt(search, 10);
      const orConditions = [
        "u.name ILIKE :s",
        "u.phone ILIKE :s",
        "u.email ILIKE :s",
      ];
      const params: any = { s: `%${search}%` };
      if (!isNaN(sn)) {
        orConditions.push('u."enrollId" = :sn');
        params.sn = sn;
      }
      qb.andWhere(`(${orConditions.join(" OR ")})`, params);
    }
    const users = await qb.getMany();
    const enriched = await this.enrichWithBedInfo(users, roomNumber);
    return this.enrichWithShelterName(enriched);
  }

  async findById(id: number) {
    const user = await this.userRepo.findOne({ where: { staffUserId: id } });
    if (!user) return null;
    const [enriched] = await this.enrichWithShelterName([user]);
    return enriched;
  }

  async findByCustomerId(customerId: number) {
    const users = await this.userRepo.find({
      where: { customerId },
      order: { name: "ASC" },
    });
    return this.enrichWithShelterName(users);
  }

  async findByDepartmentId(departmentId: number) {
    const users = await this.userRepo.find({
      where: { departmentId },
      order: { name: "ASC" },
    });
    return this.enrichWithShelterName(users);
  }

  async findByStaffNumber(staffNumber: string) {
    const users = await this.userRepo.find({
      where: { staffNumber },
      order: { name: "ASC" },
    });
    return this.enrichWithShelterName(users);
  }

  async findByEnrollId(enrollId: string) {
    const enrollIdNum = parseInt(enrollId, 10);
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        enrollId,
      );
    const qb = this.userRepo.createQueryBuilder("u").orderBy("u.name", "ASC");
    if (isUuid) {
      // Caller passed a UUID — match on the primary key only
      qb.where("u.id = :id", { id: enrollId });
    } else if (!isNaN(enrollIdNum)) {
      // Caller passed a numeric enrollId — match only on enrollId column
      qb.where('u."enrollId" = :e', { e: enrollIdNum });
    } else {
      // Fallback: string enrollId
      qb.where('u."enrollId" = :e', { e: enrollId });
    }
    const users = await qb.getMany();
    if (!users.length) throw new NotFoundException("User not found");
    return this.enrichWithShelterName(users);
  }

  private getShelterCredentials(shelter: Shelter | null) {
    return {
      baseUrl:
        this.configService.get<string>("YUNATT_BASE_URL") ||
        "https://global.yunatt.com/api/v2",
      apiToken:
        shelter?.token ||
        this.configService.get<string>("YUNATT_API_TOKEN") ||
        "b90fe4ac-3ad3-4141-96b3-3c064b6fd021",
      customerId:
        shelter?.customerId ||
        this.configService.get<string>("YUNATT_CUSTOMER_ID") ||
        "9085",
    };
  }

  /** Next enroll ID: max numeric enrollId for company + 1 (starts at 101). */
  private async getNextEnrollIdForCompany(companyId: string): Promise<number> {
    const row = await this.userRepo
      .createQueryBuilder("u")
      .select("MAX(CAST(u.enrollId AS INTEGER))", "maxEnrollId")
      .where("u.companyId = :companyId", { companyId })
      .andWhere("u.enrollId IS NOT NULL")
      .andWhere("TRIM(u.enrollId) <> ''")
      .andWhere("u.enrollId ~ '^[0-9]+$'")
      .getRawOne<{ maxEnrollId: string | null }>();

    const maxParsed =
      row?.maxEnrollId != null ? parseInt(String(row.maxEnrollId), 10) : NaN;
    const max = Number.isNaN(maxParsed)
      ? UsersService.ENROLL_ID_START - 1
      : maxParsed;

    return Math.max(max, UsersService.ENROLL_ID_START - 1) + 1;
  }

  async addUser(
    addUserDto: AddUserDto,
    shelterId: string,
    employeeId?: string,
    user?: JwtUserLike,
    companyId?: string,
  ) {
    //await this.checkRateLimit('CLIENTS', shelterId);

    addUserDto.name = formatFullPersonName(addUserDto.name);

    const { shelter, resolvedCompanyId, normalizedCaresId } =
      await this.resolveAddUserContext(addUserDto, shelterId, user, companyId);

    // Enforce plan client count limit for company/staff users
    if (resolvedCompanyId) {
      await this.planLimitsService.assertCanAdd(resolvedCompanyId, "clients");
    }

    const { baseUrl, apiToken, customerId } =
      this.getShelterCredentials(shelter);
    const existing =
      addUserDto.enrollId != null
        ? await this.userRepo.findOne({
            where: {
              staffUserId: Number(addUserDto.enrollId),
              companyId: resolvedCompanyId || undefined,
            },
          })
        : null;

    // Phone is optional. Only require/verify OTP when a phone number was provided.
    if (addUserDto.phone?.trim()) {
      if (!addUserDto.phoneOtp?.trim()) {
        throw new BadRequestException(
          "Phone OTP is required. Verify the phone number before saving.",
        );
      }

      const verifiedPhone = this.clientVerification.assertPhoneVerifiedForSave(
        addUserDto.phone,
        addUserDto.countryCode,
        addUserDto.phoneOtp,
      );
      addUserDto.phone = verifiedPhone.phone;
      addUserDto.countryCode = verifiedPhone.countryCode;
      this.clientVerification.consumePhoneVerification(
        addUserDto.phone,
        addUserDto.countryCode,
      );
    }

    const requestBody = {
      apiToken,
      cusId: parseInt(customerId, 10),
      enrollId: addUserDto.enrollId,
      staffNumber: addUserDto.staffNumber,
      name: addUserDto.name,
      departmentId: addUserDto.departmentId,
      punchPwd: addUserDto.punchPwd,
    };

    // If user already exists locally, skip Yunatt addUser call (enrollId already registered on device)
    // and just update the local record with any new fields
    if (existing) {
      const userData: any = {
        ...this.buildLocalUserData(
          addUserDto,
          shelterId,
          customerId,
          employeeId,
          resolvedCompanyId,
          normalizedCaresId,
        ),
        isEmailVerified: addUserDto.email ? false : existing.isEmailVerified,
      };
      Object.assign(existing, userData);
      const updated = await this.userRepo.save(existing);
      if (addUserDto.email?.trim()) {
        await this.clientVerification.sendClientEmailVerification(updated);
      }
      return {
        message: "User already registered on device — local record updated",
        localUser: updated,
      };
    }

    // New user — register on Yunatt device first
    const addUserUrl = `${baseUrl}/addUser`;
    const addUserStart = Date.now();
    let response: any;
    try {
      response = await firstValueFrom(
        this.httpService.post(addUserUrl, requestBody),
      );
    } catch (e: any) {
      await this.logSync({
        shelterId,
        companyId: resolvedCompanyId || shelter?.companyId,
        url: addUserUrl,
        startTime: new Date(addUserStart),
        endTime: new Date(),
        durationMs: Date.now() - addUserStart,
        status: "FAILURE",
        errorMessage: e.message,
        module: "CLIENTS",
        requestPayload: this.redactPayload(requestBody),
      });
      throw e;
    }
    await this.logSync({
      shelterId,
      companyId: resolvedCompanyId || shelter?.companyId,
      url: addUserUrl,
      startTime: new Date(addUserStart),
      endTime: new Date(),
      durationMs: Date.now() - addUserStart,
      status: response.data.result === 200 ? "SUCCESS" : "FAILURE",
      statusCode: response.data.result,
      errorMessage:
        response.data.result !== 200 ? response.data.msg : undefined,
      module: "CLIENTS",
      requestPayload: this.redactPayload(requestBody),
      responseBody: trimResponseBody(response.data),
    });
    if (response.data.result !== 200) {
      const yunattMsg = response.data.msg || "Device rejected this client";
      if (
        response.data.errCode === 400001 &&
        this.isYunattEnrollIdAlreadyExists(yunattMsg)
      ) {
        this.logger.warn(
          `[addUser] enrollId ${addUserDto.enrollId} already on Yunatt — saving locally`,
        );
        const userData = this.buildLocalUserData(
          addUserDto,
          shelterId,
          customerId,
          employeeId,
          resolvedCompanyId,
          normalizedCaresId,
        );
        const created = await this.userRepo.save(
          this.userRepo.create(userData),
        );
        if (addUserDto.email?.trim()) {
          await this.clientVerification.sendClientEmailVerification(created);
        }
        return {
          message: "User already registered on device — saved locally",
          externalApiResponse: response.data,
          localUser: created,
        };
      }
      throw new BadRequestException(yunattMsg);
    }

    const userData = this.buildLocalUserData(
      addUserDto,
      shelterId,
      customerId,
      employeeId,
      resolvedCompanyId,
      normalizedCaresId,
    );
    const created = await this.userRepo.save(this.userRepo.create(userData));
    if (addUserDto.email?.trim()) {
      await this.clientVerification.sendClientEmailVerification(created);
    }
    return {
      message: "User added successfully",
      externalApiResponse: response.data,
      localUser: created,
    };
  }

  async removeUser(removeUserDto: RemoveUserDto) {
    if (!removeUserDto.enrollId?.length) {
      throw new BadRequestException("enrollId array is required");
    }

    await this.checkRateLimit("CLIENTS");

    // Get first user using enrollId only (NOT UUID)
    const firstEnrollId = String(removeUserDto.enrollId[0]);

    const firstUser = await this.userRepo
      .createQueryBuilder("u")
      .where('u."enrollId" = :enrollId', { enrollId: firstEnrollId })
      .getOne();

    const shelter = firstUser?.shelterId
      ? await this.shelterRepo.findOne({
          where: { id: firstUser.shelterId },
        })
      : null;

    const { baseUrl, apiToken, customerId } =
      this.getShelterCredentials(shelter);

    const cusIdValue = parseInt(customerId, 10);

    if (isNaN(cusIdValue)) {
      throw new Error(`Invalid customer ID: ${customerId}`);
    }

    let externalApiSuccess = false;
    let externalApiResponse: any = null;
    let externalApiError: string | null = null;

    // Call external API
    const removeUrl = `${baseUrl}/removeUser`;
    const removeReqBody = {
      apiToken,
      cusId: cusIdValue,
      enrollId: removeUserDto.enrollId,
    };
    const removeStart = Date.now();
    try {
      const response = await firstValueFrom(
        this.httpService.post(removeUrl, removeReqBody),
      );

      if (response.data.result !== 200) {
        externalApiError = `External API error: ${response.data.msg}`;
      } else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
      }
      await this.logSync({
        shelterId: firstUser?.shelterId,
        companyId: firstUser?.companyId,
        url: removeUrl,
        startTime: new Date(removeStart),
        endTime: new Date(),
        durationMs: Date.now() - removeStart,
        status: externalApiSuccess ? "SUCCESS" : "FAILURE",
        statusCode: response.data.result,
        errorMessage: externalApiError || undefined,
        module: "CLIENTS",
        requestPayload: this.redactPayload(removeReqBody),
        responseBody: trimResponseBody(response.data),
      });
    } catch (e: any) {
      externalApiError = e.message;
      await this.logSync({
        shelterId: firstUser?.shelterId,
        companyId: firstUser?.companyId,
        url: removeUrl,
        startTime: new Date(removeStart),
        endTime: new Date(),
        durationMs: Date.now() - removeStart,
        status: "FAILURE",
        errorMessage: e.message,
        module: "CLIENTS",
        requestPayload: this.redactPayload(removeReqBody),
      });
    }

    const removedUsers: (string | number)[] = [];
    const notFoundUsers: (string | number)[] = [];

    // Remove local users using enrollId only
    for (const enrollId of removeUserDto.enrollId) {
      const enrollIdStr = String(enrollId);

      const user = await this.userRepo
        .createQueryBuilder("u")
        .where('u."enrollId" = :enrollId', {
          enrollId: enrollIdStr,
        })
        .getOne();

      if (user) {
        await this.userRepo.remove(user);
        removedUsers.push(enrollId);
      } else {
        notFoundUsers.push(enrollId);
      }
    }

    if (!externalApiSuccess && removedUsers.length === 0) {
      throw new Error(`Failed to remove users: ${externalApiError}`);
    }

    const result: any = {
      message: externalApiSuccess
        ? "Users removed from external API and local database"
        : "Users removed from local database (external API failed)",

      localDatabase: {
        removed: removedUsers,
        notFound: notFoundUsers,
        totalRequested: removeUserDto.enrollId.length,
        totalRemoved: removedUsers.length,
        totalNotFound: notFoundUsers.length,
      },
    };

    if (externalApiSuccess) {
      result.externalApiResponse = externalApiResponse;
    } else {
      result.externalApiError = externalApiError;
    }

    return result;
  }

  async updateUser(updateUserDto: UpdateUserDto) {
    if (!updateUserDto.enrollId)
      throw new BadRequestException("enrollId is required");
    await this.checkRateLimit("CLIENTS");

    const existingUser = await this.userRepo
      .createQueryBuilder("u")
      .where('u."enrollId" = :e', { e: String(updateUserDto.enrollId) })
      .getOne();
    if (!existingUser)
      throw new BadRequestException(
        `User with enrollId ${updateUserDto.enrollId} not found`,
      );
    if (existingUser.isActive === false) {
      throw new BadRequestException("Inactive clients cannot be updated");
    }

    let phoneChanged = false;
    let emailChanged = false;

    if (
      updateUserDto.phone !== undefined ||
      updateUserDto.countryCode !== undefined
    ) {
      const normalizedPhone = this.clientVerification.normalizePhoneFields(
        updateUserDto.phone ?? existingUser.phone,
        updateUserDto.countryCode ?? existingUser.countryCode,
      );
      updateUserDto.phone = normalizedPhone.phone;
      updateUserDto.countryCode = normalizedPhone.countryCode;

      phoneChanged =
        updateUserDto.phone !== existingUser.phone ||
        updateUserDto.countryCode !== existingUser.countryCode;

      if (phoneChanged) {
        if (!updateUserDto.phoneOtp?.trim()) {
          throw new BadRequestException(
            "Phone OTP is required when changing the phone number.",
          );
        }
        const verifiedPhone =
          this.clientVerification.assertPhoneVerifiedForSave(
            updateUserDto.phone,
            updateUserDto.countryCode,
            updateUserDto.phoneOtp,
          );
        updateUserDto.phone = verifiedPhone.phone;
        updateUserDto.countryCode = verifiedPhone.countryCode;
        this.clientVerification.consumePhoneVerification(
          updateUserDto.phone,
          updateUserDto.countryCode,
        );
      }

      const targetShelterId =
        (updateUserDto as any).shelterId || existingUser.shelterId;
      if (phoneChanged) {
        await this.assertUniqueAmongActiveClients({
          companyId: existingUser.companyId,
          shelterId: targetShelterId || "",
          phone: updateUserDto.phone,
          countryCode: updateUserDto.countryCode,
          excludeUserId: existingUser.id,
        });
      }
    }

    if (updateUserDto.email !== undefined) {
      emailChanged =
        this.normalizeEmail(updateUserDto.email) !==
        this.normalizeEmail(existingUser.email);
      if (emailChanged && updateUserDto.email?.trim()) {
        await this.assertUniqueAmongActiveClients({
          companyId: existingUser.companyId,
          shelterId: existingUser.shelterId || "",
          email: updateUserDto.email,
          excludeUserId: existingUser.id,
        });
      }
    }

    const caresIdUpdate = (updateUserDto as any).caresId;
    if (caresIdUpdate !== undefined && caresIdUpdate?.trim()) {
      await this.assertUniqueAmongActiveClients({
        companyId: existingUser.companyId,
        shelterId: existingUser.shelterId || "",
        caresId: caresIdUpdate,
        excludeUserId: existingUser.id,
      });
    }

    const shelterId =
      (updateUserDto as any).shelterId || existingUser.shelterId;
    const shelter = shelterId
      ? await this.shelterRepo.findOne({ where: { id: shelterId } })
      : null;
    const { baseUrl, apiToken, customerId } =
      this.getShelterCredentials(shelter);

    const cusIdValue = parseInt(customerId, 10);
    if (isNaN(cusIdValue)) throw new Error(`Invalid customer ID`);

    const extBody: any = {
      apiToken,
      cusId: cusIdValue,
      enrollId: updateUserDto.enrollId,
    };
    ["staffNumber", "name", "departmentId", "punchPwd"].forEach((f) => {
      if ((updateUserDto as any)[f] !== undefined)
        extBody[f] = (updateUserDto as any)[f];
    });

    let externalApiSuccess = false,
      externalApiResponse: any = null,
      externalApiError: string | null = null;
    const updateUrl = `${baseUrl}/updateUser`;
    const updateStart = Date.now();
    try {
      const response = await firstValueFrom(
        this.httpService.post(updateUrl, extBody),
      );
      if (response.data.result !== 200)
        externalApiError = `External API error: ${response.data.msg}`;
      else {
        externalApiSuccess = true;
        externalApiResponse = response.data;
      }
      await this.logSync({
        shelterId,
        companyId: existingUser.companyId,
        url: updateUrl,
        startTime: new Date(updateStart),
        endTime: new Date(),
        durationMs: Date.now() - updateStart,
        status: externalApiSuccess ? "SUCCESS" : "FAILURE",
        statusCode: response.data.result,
        errorMessage: externalApiError || undefined,
        module: "CLIENTS",
        requestPayload: this.redactPayload(extBody),
        responseBody: trimResponseBody(response.data),
      });
    } catch (e: any) {
      externalApiError = e.message;
      await this.logSync({
        shelterId,
        companyId: existingUser.companyId,
        url: updateUrl,
        startTime: new Date(updateStart),
        endTime: new Date(),
        durationMs: Date.now() - updateStart,
        status: "FAILURE",
        errorMessage: e.message,
        module: "CLIENTS",
        requestPayload: this.redactPayload(extBody),
      });
    }

    const updateData: any = {};
    [
      "staffNumber",
      "name",
      "departmentId",
      "punchPwd",
      "email",
      "phone",
      "countryCode",
      "idNumber",
      "mobile",
      "sex",
      "address",
    ].forEach((f) => {
      if ((updateUserDto as any)[f] !== undefined)
        updateData[f] = (updateUserDto as any)[f];
    });
    if (updateUserDto.gender !== undefined)
      updateData.sex =
        updateUserDto.gender === "Male"
          ? "0"
          : updateUserDto.gender === "Female"
            ? "1"
            : updateUserDto.gender;
    if ((updateUserDto as any).caresId !== undefined) {
      updateData.icCard = (updateUserDto as any).caresId;
    }
    if ((updateUserDto as any).shelterId !== undefined) {
      const newShelter = await this.shelterRepo.findOne({
        where: { id: (updateUserDto as any).shelterId },
      });
      if (!newShelter)
        throw new BadRequestException(
          `Shelter ${(updateUserDto as any).shelterId} not found`,
        );
      updateData.shelterId = (updateUserDto as any).shelterId;
    }

    if (emailChanged) {
      updateData.isEmailVerified = false;
      updateData.emailVerificationToken = null;
      updateData.emailVerificationExpiresAt = null;
    }

    Object.assign(existingUser, updateData);
    const updatedUser = await this.userRepo.save(existingUser);

    if (emailChanged && updatedUser.email?.trim()) {
      await this.clientVerification.sendClientEmailVerification(updatedUser);
    }

    const result: any = {
      message: externalApiSuccess
        ? "User updated in external API and local database"
        : "User updated in local database (external API failed)",
      localDatabase: {
        updated: true,
        user: {
          id: updatedUser.id,
          enrollId: updatedUser.enrollId,
          name: updatedUser.name,
          staffNumber: updatedUser.staffNumber,
        },
      },
    };
    if (externalApiSuccess) result.externalApiResponse = externalApiResponse;
    else result.externalApiError = externalApiError;
    return result;
  }

  async bulkUpload(
    uploadExcelDto: UsersUploadExcelDto,
    shelterId: string,
    employeeId?: string,
  ) {
    try {
      let base64Data = uploadExcelDto.file;
      if (base64Data.includes(",")) base64Data = base64Data.split(",")[1];
      else base64Data = base64Data.replace(/^data:.*;base64,/, "");
      const workbook = XLSX.read(Buffer.from(base64Data, "base64"), {
        type: "buffer",
      });
      const data = XLSX.utils.sheet_to_json(
        workbook.Sheets[workbook.SheetNames[0]],
      );
      if (!data?.length) throw new BadRequestException("Excel file is empty");
      const results = { created: 0, skipped: 0, errors: [] as string[] };
      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any,
          rn = i + 2;
        try {
          const enrollId = this.getFieldValue(row, [
            "Enroll ID",
            "enrollId",
            "EnrollId",
          ]);
          const staffNumber = this.getFieldValue(row, [
            "Staff Number",
            "staffNumber",
            "StaffNumber",
          ]);
          const name = this.getFieldValue(row, [
            "Name",
            "name",
            "Full Name",
            "fullName",
          ]);
          const departmentId = this.getFieldValue(row, [
            "Department ID",
            "departmentId",
            "DepartmentId",
          ]);
          const punchPwd = this.getFieldValue(row, [
            "Punch Password",
            "punchPwd",
            "PunchPwd",
          ]);
          if (
            !enrollId ||
            !staffNumber ||
            !name ||
            !departmentId ||
            !punchPwd
          ) {
            results.errors.push(`Row ${rn}: Missing required fields`);
            results.skipped++;
            continue;
          }
          const enrollIdNum = parseInt(enrollId, 10),
            deptNum = parseInt(departmentId, 10);
          if (isNaN(enrollIdNum)) {
            results.errors.push(`Row ${rn}: enrollId must be a number`);
            results.skipped++;
            continue;
          }
          if (isNaN(deptNum)) {
            results.errors.push(`Row ${rn}: departmentId must be a number`);
            results.skipped++;
            continue;
          }
          await this.addUser(
            {
              enrollId: enrollIdNum,
              staffNumber,
              name,
              departmentId: deptNum,
              punchPwd,
            },
            shelterId,
            employeeId,
          );
          results.created++;
        } catch (e) {
          results.errors.push(`Row ${rn}: ${e.message}`);
          results.skipped++;
        }
      }
      return {
        message: "Bulk upload completed",
        results: { total: data.length, ...results },
      };
    } catch (e) {
      throw new BadRequestException(
        `Failed to process Excel file: ${e.message}`,
      );
    }
  }

  private getFieldValue(row: any, keys: string[]): string | undefined {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== null && row[k] !== "")
        return String(row[k]).trim();
    }
    return undefined;
  }

  private async enrichWithShelterName(users: any[]): Promise<any[]> {
    if (!users?.length) return [];
    const shelterIds = [
      ...new Set(users.map((u) => u.shelterId).filter(Boolean)),
    ];
    const shelterMap = new Map<
      string,
      { name: string; code?: string | null }
    >();
    if (shelterIds.length) {
      const shelters = await this.shelterRepo
        .createQueryBuilder("s")
        .select(["s.id", "s.name", "s.code"])
        .where("s.id IN (:...ids)", { ids: shelterIds })
        .getMany();
      shelters.forEach((s) =>
        shelterMap.set(s.id, { name: s.name, code: s.code }),
      );
    }
    return users.map((u) => {
      const shelter = u.shelterId ? shelterMap.get(u.shelterId) : null;
      return {
        ...u,
        shelterName: shelter?.name ?? null,
        shelterCode: shelter?.code ?? null,
        gender:
          u.sex === "0" ? "Male" : u.sex === "1" ? "Female" : u.sex || null,
        caresId: u.icCard || null,
      };
    });
  }

  private async enrichWithBedInfo(
    users: any[],
    roomNumberFilter?: string,
  ): Promise<any[]> {
    if (!users?.length) return [];
    const enrollIds = users
      .map((u) => {
        const e = u.enrollId || u.id;
        return typeof e === "string" ? parseInt(e, 10) : e;
      })
      .filter((e) => e != null && !isNaN(e));
    if (!enrollIds.length) return users.map((u) => ({ ...u, bed: null }));

    const qb = this.roomRepo.createQueryBuilder("r");
    if (roomNumberFilter)
      qb.andWhere("r.roomNumber = :roomNumber", {
        roomNumber: roomNumberFilter,
      });
    const rooms = await qb.getMany();
    const bedMap = new Map<number, any>();
    rooms.forEach((r) =>
      (r.beds || []).forEach((b: any) => {
        if (!b.assignedUserId) return;
        const e =
          typeof b.assignedUserId === "string"
            ? parseInt(b.assignedUserId, 10)
            : b.assignedUserId;
        if (!isNaN(e) && enrollIds.includes(e))
          bedMap.set(e, {
            roomId: r.id,
            roomNumber: r.roomNumber,
            bedNumber: b.bedNumber,
            floor: r.floor,
          });
      }),
    );

    const enriched = users.map((u) => {
      const e =
        typeof (u.enrollId || u.id) === "string"
          ? parseInt(u.enrollId || u.id, 10)
          : u.enrollId || u.id;
      return { ...u, bed: bedMap.get(e) || null };
    });
    return roomNumberFilter
      ? enriched.filter((u) => u.bed?.roomNumber === roomNumberFilter)
      : enriched;
  }

  async getBedHistoryByClientId(clientId: string, shelterId?: string) {
    const clientWhere: any = { id: clientId };
    if (shelterId) clientWhere.shelterId = shelterId;
    const client = await this.clientRepo.findOne({ where: clientWhere });
    if (!client) throw new BadRequestException(`Client ${clientId} not found`);

    const userWhere: any = {};
    if (shelterId) userWhere.shelterId = shelterId;
    const user = await this.userRepo.findOne({
      where: [
        { email: client.email, ...userWhere },
        { phone: client.phone, ...userWhere },
      ],
    });
    if (!user)
      return {
        client: {
          id: client.id,
          fullName: client.fullName,
          email: client.email,
          phone: client.phone,
        },
        user: null,
        bedHistory: [],
        message: "No user found for this client",
      };

    const enrollIdNum = parseInt(String(user.enrollId), 10);
    if (isNaN(enrollIdNum))
      throw new BadRequestException(
        `User found but enrollId is not a valid number: ${user.enrollId}`,
      );
    return this._buildBedHistory(user, client, enrollIdNum, shelterId);
  }

  async getBedHistoryByEnrollId(enrollId: string | number, shelterId?: string) {
    const enrollIdNum =
      typeof enrollId === "string" ? parseInt(enrollId, 10) : enrollId;
    if (isNaN(enrollIdNum))
      throw new BadRequestException(`Invalid enrollId: ${enrollId}`);
    const qb = this.userRepo
      .createQueryBuilder("u")
      .where('u."enrollId" = :e', { e: String(enrollId) });
    if (shelterId) qb.andWhere("u.shelterId = :shelterId", { shelterId });
    const user = await qb.getOne();
    if (!user)
      throw new BadRequestException(`User with enrollId ${enrollId} not found`);
    const client = await this.clientRepo
      .createQueryBuilder("c")
      .where("(c.email = :email OR c.phone = :phone)", {
        email: user.email,
        phone: user.phone,
      })
      .andWhere(
        shelterId ? "c.shelterId = :shelterId" : "1=1",
        shelterId ? { shelterId } : {},
      )
      .getOne();
    return this._buildBedHistory(user, client, enrollIdNum, shelterId);
  }

  private async _buildBedHistory(
    user: any,
    client: any,
    enrollIdNum: number,
    shelterId?: string,
  ) {
    const histQb = (repo: Repository<any>) => {
      const qb = repo.createQueryBuilder("r");
      qb.where('r."enrollId" = :e OR r."enrollId" = :es', {
        e: enrollIdNum,
        es: String(enrollIdNum),
      });
      if (shelterId) qb.andWhere("r.shelterId = :shelterId", { shelterId });
      return qb;
    };

    const [checkInHistory, attendanceHistory, bedAssignmentHistory] =
      await Promise.all([
        histQb(this.checkInCheckOutRepo)
          .orderBy("r.attendanceTime", "DESC")
          .getMany(),
        this.attendanceRepo
          .createQueryBuilder("a")
          .where(
            '(a."enrollId" = :e OR a."enrollId" = :es) AND a.source = :src AND a."roomNumber" IS NOT NULL',
            { e: enrollIdNum, es: String(enrollIdNum), src: "manual" },
          )
          .andWhere(
            shelterId ? "a.shelterId = :shelterId" : "1=1",
            shelterId ? { shelterId } : {},
          )
          .orderBy("a.arriveTimeStr", "DESC")
          .getMany(),
        this.bedHistoryRepo
          .createQueryBuilder("h")
          .where('h."enrollId" = :e', { e: enrollIdNum })
          .andWhere(
            shelterId ? "h.shelterId = :shelterId" : "1=1",
            shelterId ? { shelterId } : {},
          )
          .orderBy('h."createdAt"', "DESC")
          .getMany(),
      ]);

    // Current bed
    const roomQb = this.roomRepo.createQueryBuilder("r");
    if (shelterId) roomQb.andWhere("r.shelterId = :shelterId", { shelterId });
    const rooms = await roomQb.getMany();
    let currentBed: any = null;
    for (const room of rooms) {
      const bed = (room.beds || []).find((b: any) => {
        const e =
          typeof b.assignedUserId === "string"
            ? parseInt(b.assignedUserId, 10)
            : b.assignedUserId;
        return e === enrollIdNum;
      });
      if (bed) {
        currentBed = {
          roomId: room.id,
          roomNumber: room.roomNumber,
          bedNumber: bed.bedNumber,
          floor: room.floor,
          status: bed.assignedUserId ? "occupied" : bed.status || "vacant",
        };
        break;
      }
    }

    // Safe date parser — always returns a valid Date or null
    const safeDate = (val: any): Date | null => {
      if (!val) return null;
      const d = val instanceof Date ? val : new Date(val);
      return isNaN(d.getTime()) ? null : d;
    };

    const historyMap = new Map<string, any>();

    checkInHistory.forEach((r) => {
      const ts = safeDate(r.attendanceTime);
      const k = `${r.roomNumber}-${r.bedNumber}-${ts?.toISOString() ?? "unknown"}`;
      if (!historyMap.has(k)) {
        historyMap.set(k, {
          roomNumber: r.roomNumber,
          bedNumber: r.bedNumber,
          action: r.action,
          attendanceTime: ts ?? new Date(),
          userName: r.userName,
          enrollId: r.enrollId,
          source: "check-in-check-out",
        });
      }
    });

    attendanceHistory.forEach((r) => {
      // arriveTime is a bigint (ms epoch); arriveTimeStr is a formatted string fallback
      let ts: Date | null = null;
      if (r.arriveTime) {
        const epoch =
          typeof r.arriveTime === "string"
            ? parseInt(r.arriveTime, 10)
            : r.arriveTime;
        if (!isNaN(epoch)) ts = new Date(epoch);
      }
      if (!ts) ts = safeDate(r.arriveTimeStr);

      const k = `${r.roomNumber}-${r.bedNumber}-${ts?.toISOString() ?? r.arriveTimeStr ?? "unknown"}`;
      if (!historyMap.has(k)) {
        historyMap.set(k, {
          roomNumber: r.roomNumber,
          bedNumber: r.bedNumber,
          action: r.inout === 0 ? "check-in" : "check-out",
          attendanceTime: ts ?? new Date(),
          arriveTimeStr: r.arriveTimeStr,
          userName: r.staffName,
          enrollId: r.enrollId,
          source: "attendance",
        });
      }
    });

    // Canonical assign/unassign events from bed_assignment_history. This is the source
    // of truth for explicit (un)assignments, including auto-unassign on client inactivation.
    const roomFloorByNumber = new Map<string, any>();
    rooms.forEach((rm) => {
      if (rm.roomNumber != null)
        roomFloorByNumber.set(String(rm.roomNumber), (rm as any).floor);
    });

    bedAssignmentHistory.forEach((h) => {
      const ts = safeDate(h.createdAt);
      historyMap.set(`bah-${h.id}`, {
        _id: h.id,
        roomNumber: h.roomNumber,
        bedNumber: h.bedNumber,
        floor: roomFloorByNumber.get(String(h.roomNumber)) ?? "-",
        action: h.action,
        attendanceTime: ts ?? new Date(),
        userName: h.clientName || user.name,
        enrollId: h.enrollId,
        source: "bed-assignment-history",
      });
    });

    if (currentBed) {
      // If the live current bed already has a matching 'assigned' history row, mark it
      // as current rather than adding a duplicate synthetic entry.
      let markedCurrent = false;
      for (const entry of historyMap.values()) {
        if (
          entry.source === "bed-assignment-history" &&
          entry.action === "assigned" &&
          String(entry.roomNumber) === String(currentBed.roomNumber) &&
          String(entry.bedNumber) === String(currentBed.bedNumber)
        ) {
          entry.isCurrent = true;
          markedCurrent = true;
          break;
        }
      }
      if (
        !markedCurrent &&
        !historyMap.has(
          `${currentBed.roomNumber}-${currentBed.bedNumber}-current`,
        )
      ) {
        historyMap.set(
          `${currentBed.roomNumber}-${currentBed.bedNumber}-current`,
          {
            ...currentBed,
            action: "assigned",
            attendanceTime: new Date(),
            userName: user.name,
            enrollId: enrollIdNum,
            source: "current-assignment",
            isCurrent: true,
          },
        );
      }
    }

    const bedHistory = Array.from(historyMap.values()).sort((a, b) => {
      const ta =
        a.attendanceTime instanceof Date
          ? a.attendanceTime.getTime()
          : new Date(a.attendanceTime || 0).getTime();
      const tb =
        b.attendanceTime instanceof Date
          ? b.attendanceTime.getTime()
          : new Date(b.attendanceTime || 0).getTime();
      const safeA = isNaN(ta) ? 0 : ta;
      const safeB = isNaN(tb) ? 0 : tb;
      return safeB - safeA;
    });

    return {
      user: {
        id: user.id,
        enrollId: user.enrollId,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
      client: client
        ? {
            id: client.id,
            fullName: client.fullName,
            email: client.email,
            phone: client.phone,
          }
        : null,
      currentBed,
      bedHistory,
    };
  }
}
