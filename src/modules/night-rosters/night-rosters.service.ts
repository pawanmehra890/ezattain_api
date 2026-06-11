import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, In, Repository } from "typeorm";
import { NightRoster } from "./entities/night-roster.entity";
import { NightRosterDailyRoster } from "./entities/night-roster-daily-roster.entity";
import { Room } from "../rooms/entities/room.entity";
import { BedAssignmentHistory } from "../rooms/entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { StaffUser } from "../users/entities/user.entity";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { UploadNightRosterDto } from "./dto/upload-night-roster.dto";

import { NightRosterEmployeeSelection } from "./entities/night-roster-employee-selection.entity";
import { Employee } from "../employees/entities/employee.entity";
import { AuthUser } from "../auth/entities/auth-user.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { CreateNightRosterEmployeeSelectionDto } from "./dto/create-night-roster-employee-selection.dto";

import { ClientPass } from "../passes/entities/client-pass.entity";
import { NightRosterClientCheck } from "./entities/night-roster-client-check.entity";
import { SaveNightRosterClientChecksDto } from "./dto/save-night-roster-client-checks.dto";

@Injectable()
export class NightRostersService {
  private readonly logger = new Logger(NightRostersService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(NightRoster)
    private readonly nightRosterRepository: Repository<NightRoster>,
    @InjectRepository(NightRosterDailyRoster)
    private readonly nightRosterDailyRepository: Repository<NightRosterDailyRoster>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
    @InjectRepository(BedAssignmentHistory)
    private readonly historyRepo: Repository<BedAssignmentHistory>,
    @InjectRepository(Shelter)
    private readonly shelterRepo: Repository<Shelter>,
    @InjectRepository(StaffUser)
    private readonly staffUserRepo: Repository<StaffUser>,
    @InjectRepository(NightRosterEmployeeSelection)
    private readonly selectionRepo: Repository<NightRosterEmployeeSelection>,
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(AuthUser)
    private readonly authUserRepo: Repository<AuthUser>,
    @InjectRepository(EmployeeFacility)
    private readonly employeeFacilityRepo: Repository<EmployeeFacility>,
    @InjectRepository(ClientPass)
    private readonly clientPassRepo: Repository<ClientPass>,
    @InjectRepository(NightRosterClientCheck)
    private readonly clientChecksRepo: Repository<NightRosterClientCheck>,
  ) {
    this.bucket = this.configService.get<string>("AWS_S3_BUCKET") || "";
    this.cdnUrl = (
      this.configService.get<string>("AWS_CLOUDFRONT_URL") || ""
    ).replace(/\/$/, "");

    this.s3 = new S3Client({
      region: this.configService.get<string>("AWS_REGION") || "us-east-1",
      credentials: {
        accessKeyId: this.configService.get<string>("AWS_ACCESS_KEY_ID") || "",
        secretAccessKey:
          this.configService.get<string>("AWS_SECRET_ACCESS_KEY") || "",
      },
    });

    this.logger.log(
      `S3 storage ready for Night Rosters — bucket: ${this.bucket}, CDN: ${this.cdnUrl}`,
    );
  }

  /**
   * Helper to upload a Buffer to AWS S3.
   */
  private async uploadBufferToS3(
    buffer: Buffer,
    folder: string,
    filename: string,
    mimeType = "application/pdf",
  ): Promise<string> {
    const extMatch = filename.match(/\.([^.]+)$/);
    const ext = extMatch ? extMatch[1] : "pdf";
    const baseName = filename.replace(/\.[^.]+$/, "");
    const cleanBaseName = baseName.replace(/[^a-zA-Z0-9-_]/g, "_");
    const key = `${folder}/${cleanBaseName}-${Date.now()}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );

    const url = `${this.cdnUrl}/${key}`;
    this.logger.log(`Uploaded Night Roster to S3: ${key} → ${url}`);
    return url;
  }

  /**
   * Upload a Night Roster PDF using multipart file upload (Multer).
   */
  async uploadRosterFile(
    file: any,
    companyId: string,
    shelterId?: string,
    uploadedBy?: string,
    staffName?: string,
    supervisorName?: string,
  ): Promise<NightRoster> {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }

    if (file.mimetype !== "application/pdf") {
      throw new BadRequestException("Only PDF files are allowed");
    }

    // Upload to S3 under the folder 'night-rosters'
    const fileUrl = await this.uploadBufferToS3(
      file.buffer,
      "night-rosters",
      file.originalname,
      file.mimetype,
    );

    // Save metadata to database
    const roster = this.nightRosterRepository.create({
      companyId,
      shelterId,
      fileUrl,
      fileName: file.originalname,
      uploadedBy,
      staffName: staffName || null,
      supervisorName: supervisorName || null,
    });

    return this.nightRosterRepository.save(roster);
  }

  /**
   * Upload a Night Roster PDF using base64 payload.
   */
  async uploadRosterBase64(
    dto: UploadNightRosterDto,
    companyId: string,
    uploadedBy?: string,
  ): Promise<NightRoster> {
    const { file, fileName, shelterId, staffName, supervisorName } = dto;

    if (!file?.trim()) {
      throw new BadRequestException("File content is required");
    }

    const base64Data = file.includes(",")
      ? file.split(",")[1]
      : file.replace(/^data:.*;base64,/, "");

    const buffer = Buffer.from(base64Data, "base64");

    // Detect mime type from data URL if present, otherwise default to application/pdf
    const mimeMatch = file.match(/^data:([^;]+);base64,/);
    const mimeType = mimeMatch ? mimeMatch[1] : "application/pdf";

    if (mimeType !== "application/pdf") {
      throw new BadRequestException("Only PDF files are allowed");
    }

    // Upload to S3 under the folder 'night-rosters'
    const fileUrl = await this.uploadBufferToS3(
      buffer,
      "night-rosters",
      fileName,
      mimeType,
    );

    // Save metadata to database
    const roster = this.nightRosterRepository.create({
      companyId,
      shelterId,
      fileUrl,
      fileName,
      uploadedBy,
      staffName: staffName || null,
      supervisorName: supervisorName || null,
    });

    return this.nightRosterRepository.save(roster);
  }

  /**
   * Retrieve night rosters for a given company (and optionally filtered by shelter).
   */
  async getRosters(
    companyId: string,
    shelterId?: string,
  ): Promise<NightRoster[]> {
    const queryBuilder = this.nightRosterRepository
      .createQueryBuilder("roster")
      .where("roster.companyId = :companyId", { companyId })
      .orderBy("roster.createdAt", "DESC");

    if (shelterId) {
      queryBuilder.andWhere("roster.shelterId = :shelterId", { shelterId });
    }

    return queryBuilder.getMany();
  }

  async syncNightRoster(
    companyId: string,
    shelterId?: string,
    createdBy?: string,
    targetDate?: Date,
  ): Promise<NightRosterDailyRoster> {
    const now = targetDate || new Date();
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const roomQuery = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL");
    if (shelterId) {
      roomQuery.andWhere("r.shelterId = :shelterId", { shelterId });
    } else if (companyId) {
      roomQuery.andWhere("r.companyId = :companyId", { companyId });
    }
    const rooms = await roomQuery.getMany();

    const shelterIds = Array.from(
      new Set(rooms.map((room) => room.shelterId).filter(Boolean)),
    );

    const historyWhere: any = {
      action: "assigned",
      createdAt: Between(since, now),
    };
    if (shelterId) {
      historyWhere.shelterId = shelterId;
    } else if (shelterIds.length > 0) {
      historyWhere.shelterId = In(shelterIds);
    }

    const historyRows = await this.historyRepo.find({
      where: historyWhere,
      order: { createdAt: "ASC" },
    });

    const roomById = new Map(rooms.map((room) => [room.id, room]));
    const shelters = shelterIds.length
      ? await this.shelterRepo.findBy({ id: In(shelterIds) })
      : [];
    const shelterById = new Map(
      shelters.map((shelter) => [shelter.id, shelter]),
    );

    const userIds = Array.from(
      new Set(historyRows.map((row) => String(row.enrollId)).filter(Boolean)),
    );
    const users = userIds.length
      ? await this.staffUserRepo.find({
          where: { enrollId: In(userIds) },
        })
      : [];
    const userByEnroll = new Map(
      users.map((user) => [String(user.enrollId), user]),
    );

    const assignments = historyRows.map((row) => {
      const room = roomById.get(row.roomId);
      const shelter = row.shelterId
        ? shelterById.get(row.shelterId)
        : room?.shelterId
          ? shelterById.get(room.shelterId)
          : undefined;
      const bed = room?.beds?.find((b: any) => b.bedNumber === row.bedNumber);
      const user = userByEnroll.get(String(row.enrollId));
      const status = bed
        ? bed.assignedUserId
          ? "occupied"
          : bed.status || "vacant"
        : "occupied";
      return {
        roomId: row.roomId,
        roomNumber: row.roomNumber,
        facilityName: shelter?.name || null,
        unitBed: `${row.roomNumber}/${row.bedNumber}`,
        bedNumber: row.bedNumber,
        floor: room?.floor ?? null,
        status,
        clientName: row.clientName ?? null,
        caresId: user?.icCard || null,
        enrollId: row.enrollId,
        shelterId: row.shelterId,
        assignedAt: row.createdAt,
      };
    });

    const dedupedAssignments = Array.from(
      assignments
        .reduce((map, assignment) => {
          const key = `${assignment.roomId}:${assignment.bedNumber}`;
          const existing = map.get(key);
          if (
            !existing ||
            new Date(assignment.assignedAt) > new Date(existing.assignedAt)
          ) {
            map.set(key, assignment);
          }
          return map;
        }, new Map<string, any>())
        .values(),
    );

    const snapshotData = {
      type: "assigned_24h",
      generatedAt: now.toISOString(),
      totalAssignments: dedupedAssignments.length,
      assignments: dedupedAssignments,
    };

    const dayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const rosterWhere: any = {
      companyId,
      rosterDate: Between(dayStart, dayEnd),
    };

    if (shelterId) {
      rosterWhere.shelterId = shelterId;
    }

    let dailyRoster = await this.nightRosterDailyRepository.findOne({
      where: rosterWhere,
    });

    if (dailyRoster) {
      dailyRoster.rosterDate = now;
      dailyRoster.data = snapshotData;
      dailyRoster.createdBy = createdBy;
      return this.nightRosterDailyRepository.save(dailyRoster);
    }

    dailyRoster = this.nightRosterDailyRepository.create({
      companyId,
      shelterId,
      rosterDate: now,
      data: snapshotData,
      createdBy,
    });

    return this.nightRosterDailyRepository.save(dailyRoster);
  }

  async getOrCreateDailyRoster(
    companyId: string,
    shelterId: string,
    dateStr?: string,
    userId?: string,
  ): Promise<NightRosterDailyRoster> {
    const targetDate = dateStr ? new Date(dateStr) : new Date();
    const dayStart = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate()));
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    let dailyRoster = await this.nightRosterDailyRepository.findOne({
      where: {
        companyId,
        shelterId,
        rosterDate: Between(dayStart, dayEnd),
      },
    });

    if (!dailyRoster) {
      dailyRoster = await this.syncNightRoster(companyId, shelterId, userId, targetDate);
    }

    return dailyRoster;
  }

  async getDailyRosters(
    companyId: string,
    shelterId?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<NightRosterDailyRoster[]> {
    const qb = this.nightRosterDailyRepository
      .createQueryBuilder("roster")
      .where("roster.companyId = :companyId", { companyId })
      .orderBy("roster.rosterDate", "DESC");

    if (shelterId) {
      qb.andWhere("roster.shelterId = :shelterId", { shelterId });
    }
    if (startDate) {
      qb.andWhere("roster.rosterDate >= :startDate", {
        startDate: `${startDate}T00:00:00Z`,
      });
    }
    if (endDate) {
      const endDatePlusOne = new Date(`${endDate}T00:00:00Z`);
      endDatePlusOne.setUTCDate(endDatePlusOne.getUTCDate() + 1);
      qb.andWhere("roster.rosterDate < :endDate", {
        endDate: endDatePlusOne.toISOString(),
      });
    }

    return qb.getMany();
  }

  async createEmployeeSelection(
    dto: CreateNightRosterEmployeeSelectionDto,
    companyId: string,
    selectedBy?: string,
  ) {
    if (!dto.employeeId) {
      throw new BadRequestException("employeeId is required");
    }

    let employeeName = "";
    let shelterId: string | undefined;
    let finalCompanyId = companyId;

    // 1. Try to find the employee in the employees table
    const employee = await this.employeeRepo.findOne({
      where: { id: dto.employeeId },
    });

    if (employee) {
      employeeName = employee.fullName || employee.email || "";
      shelterId = employee.shelterId;
      if (employee.companyId) {
        finalCompanyId = employee.companyId;
      }
    } else {
      // 2. Fallback to auth_users table (role: staff)
      const staffUser = await this.authUserRepo.findOne({
        where: { id: dto.employeeId, role: "staff" },
      });

      if (!staffUser) {
        throw new BadRequestException(
          `Employee or Staff User with ID ${dto.employeeId} not found`,
        );
      }

      employeeName = [staffUser.firstName, staffUser.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();
      if (!employeeName) {
        employeeName = staffUser.email;
      }

      if (staffUser.parentId) {
        finalCompanyId = staffUser.parentId;
      }

      // Check primary facility mapping
      const facilityMap = await this.employeeFacilityRepo.findOne({
        where: { employeId: staffUser.id },
      });
      if (facilityMap) {
        shelterId = facilityMap.facilityId;
      }
    }

    let facilityName: string | null = null;
    if (shelterId) {
      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });
      facilityName = shelter?.name || null;
    }

    const selectedAt = new Date();

    const selection = this.selectionRepo.create({
      companyId: finalCompanyId,
      shelterId,
      employeeId: dto.employeeId,
      employeeName: employeeName || null,
      facilityName,
      selectedBy,
      selectedByName: dto.keyName,
      selectedAt,
      confirmed: Boolean(dto.confirmed),
      payload: dto.payload || null,
    });

    return this.selectionRepo.save(selection);
  }

  async getEmployeeSelections(
    companyId: string,
    shelterId?: string,
    employeeId?: string,
    page = 1,
    limit = 15,
  ) {
    const qb = this.selectionRepo
      .createQueryBuilder("selection")
      .where("selection.companyId = :companyId", { companyId })
      .orderBy("selection.createdAt", "DESC");

    if (shelterId) {
      qb.andWhere("selection.shelterId = :shelterId", { shelterId });
    }
    if (employeeId) {
      qb.andWhere("selection.employeeId = :employeeId", { employeeId });
    }

    qb.skip((page - 1) * limit).take(limit);

    const [data, total] = await qb.getManyAndCount();
    return { data, total, page, limit };
  }

  async confirmEmployeeSelection(
    id: string,
    companyId: string,
    confirmedBy?: string,
    confirmedByName?: string,
  ) {
    const selection = await this.selectionRepo.findOne({
      where: { id, companyId },
    });
    if (!selection) {
      throw new BadRequestException("Selection not found");
    }

    if (selection.confirmed) {
      return selection;
    }

    selection.confirmed = true;
    selection.confirmedBy = confirmedBy;
    selection.confirmedByName = confirmedByName;
    selection.confirmedAt = new Date();

    return this.selectionRepo.save(selection);
  }

  async getClientChecks(companyId: string, shelterId: string, dateStr?: string, userId?: string) {
    const dailyRoster = await this.getOrCreateDailyRoster(companyId, shelterId, dateStr, userId);

    // 1. Check if there are already checks saved in the database
    const savedChecks = await this.clientChecksRepo.find({
      where: { dailyRosterId: dailyRoster.id, companyId },
      order: { clientName: "ASC" },
    });

    if (savedChecks.length > 0) {
      return savedChecks;
    }

    // 2. If no checks exist yet, compile them dynamically from the daily roster's assignments
    const assignments = dailyRoster.data?.assignments || [];
    const checks: any[] = [];

    for (const assignment of assignments) {
      const enrollId = assignment.enrollId;
      if (enrollId == null) continue;

      // Check if the client has an active pass at rosterDate
      const pass = await this.clientPassRepo
        .createQueryBuilder("pass")
        .where("pass.enrollId = :enrollId", { enrollId: Number(enrollId) })
        .andWhere("pass.shelterId = :shelterId", {
          shelterId: dailyRoster.shelterId,
        })
        .andWhere("pass.startDate <= :rosterDate", {
          rosterDate: dailyRoster.rosterDate,
        })
        .andWhere("pass.endDate >= :rosterDate", {
          rosterDate: dailyRoster.rosterDate,
        })
        .getOne();

      const hasPass = !!pass;
      checks.push({
        enrollId: Number(enrollId),
        clientName: assignment.clientName || null,
        checked: false,
        status: hasPass ? "has_pass" : "absent",
      });
    }

    // Sort by clientName to maintain alphabetical order
    checks.sort((a, b) =>
      (a.clientName || "").localeCompare(b.clientName || ""),
    );

    return checks;
  }

  async saveClientChecks(
    dto: SaveNightRosterClientChecksDto,
    companyId: string,
    checkedBy?: string,
    checkedByName?: string,
  ) {
    const dailyRoster = await this.getOrCreateDailyRoster(companyId, dto.shelterId, dto.date, checkedBy);

    const savedChecks: NightRosterClientCheck[] = [];

    for (const check of dto.checks) {
      const enrollId = check.enrollId;
      let status = "absent";

      if (check.checked) {
        status = "present";
      } else {
        // Check if the client has an active pass at rosterDate
        const pass = await this.clientPassRepo
          .createQueryBuilder("pass")
          .where("pass.enrollId = :enrollId", { enrollId: Number(enrollId) })
          .andWhere("pass.shelterId = :shelterId", {
            shelterId: dailyRoster.shelterId,
          })
          .andWhere("pass.startDate <= :rosterDate", {
            rosterDate: dailyRoster.rosterDate,
          })
          .andWhere("pass.endDate >= :rosterDate", {
            rosterDate: dailyRoster.rosterDate,
          })
          .getOne();

        if (pass) {
          status = "has_pass";
        }
      }

      // Try to find an existing check record to update, or create a new one
      let record = await this.clientChecksRepo.findOne({
        where: { dailyRosterId: dailyRoster.id, enrollId, companyId },
      });

      const now = new Date();

      if (record) {
        record.checked = check.checked;
        record.status = status;
        record.clientName = check.clientName || record.clientName;
        record.checkedBy = checkedBy || record.checkedBy;
        record.checkedByName = checkedByName || record.checkedByName;
        record.checkedAt = now;
      } else {
        record = this.clientChecksRepo.create({
          companyId,
          shelterId: dailyRoster.shelterId,
          dailyRosterId: dailyRoster.id,
          enrollId,
          clientName: check.clientName || null,
          checked: check.checked,
          status,
          checkedBy,
          checkedByName,
          checkedAt: now,
        });
      }

      const saved = await this.clientChecksRepo.save(record);
      savedChecks.push(saved);
    }

    // Sort saved checks for consistent response
    savedChecks.sort((a, b) =>
      (a.clientName || "").localeCompare(b.clientName || ""),
    );

    return savedChecks;
  }
}
