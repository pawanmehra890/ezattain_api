import { Injectable, Logger, BadRequestException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, In, Repository } from "typeorm";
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
import { SaveNightRosterClientChecksDto } from "./dto/save-night-roster-client-checks.dto";
import { isAdminRole } from "../../common/utils/role.utils";

@Injectable()
export class NightRostersService {
  private readonly logger = new Logger(NightRostersService.name);
  private readonly s3: S3Client;
  private readonly bucket: string;
  private readonly cdnUrl: string;

  constructor(
    private readonly configService: ConfigService,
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
    dailyRosterId: string,
    companyId: string,
    uploadedBy?: string,
    staffName?: string,
    supervisorName?: string,
  ): Promise<NightRosterEmployeeSelection> {
    if (!file) {
      throw new BadRequestException("No file uploaded");
    }

    if (file.mimetype !== "application/pdf") {
      throw new BadRequestException("Only PDF files are allowed");
    }

    // Find the employee selection record to update
    const selection = await this.selectionRepo.findOne({
      where: { id: dailyRosterId, companyId },
    });

    if (!selection) {
      throw new BadRequestException(`Employee selection with ID ${dailyRosterId} not found`);
    }

    // Upload to S3 under the folder 'night-rosters'
    const fileUrl = await this.uploadBufferToS3(
      file.buffer,
      "night-rosters",
      file.originalname,
      file.mimetype,
    );

    // Save metadata directly to the employee selection
    selection.fileUrl = fileUrl;
    selection.fileName = file.originalname;
    selection.isUploaded = true;
    selection.uploadedBy = uploadedBy || null;
    selection.uploadedAt = new Date();
    selection.staffName = staffName || null;
    selection.supervisorName = supervisorName || null;

    return this.selectionRepo.save(selection);
  }

  /**
   * Upload a Night Roster PDF using base64 payload.
   */
  async uploadRosterBase64(
    dto: UploadNightRosterDto,
    companyId: string,
    uploadedBy?: string,
  ): Promise<NightRosterEmployeeSelection> {
    const { file, fileName, dailyRosterId, staffName, supervisorName } = dto;

    if (!file?.trim()) {
      throw new BadRequestException("File content is required");
    }

    if (!fileName?.trim()) {
      throw new BadRequestException("fileName is required for base64 uploads");
    }

    // Find the employee selection record to update
    const selection = await this.selectionRepo.findOne({
      where: { id: dailyRosterId, companyId },
    });

    if (!selection) {
      throw new BadRequestException(`Employee selection with ID ${dailyRosterId} not found`);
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

    // Save metadata directly to the employee selection
    selection.fileUrl = fileUrl;
    selection.fileName = fileName;
    selection.isUploaded = true;
    selection.uploadedBy = uploadedBy || null;
    selection.uploadedAt = new Date();
    selection.staffName = staffName || null;
    selection.supervisorName = supervisorName || null;

    return this.selectionRepo.save(selection);
  }

  /**
   * Retrieve night rosters for a given company (and optionally filtered by shelter).
   */
  async getRosters(
    companyId: string,
    shelterId?: string,
  ): Promise<NightRosterEmployeeSelection[]> {
    const queryBuilder = this.selectionRepo
      .createQueryBuilder("selection")
      .where("selection.companyId = :companyId", { companyId })
      .andWhere("selection.isUploaded = :isUploaded", { isUploaded: true })
      .orderBy("selection.uploadedAt", "DESC");

    if (shelterId) {
      queryBuilder.andWhere("selection.shelterId = :shelterId", { shelterId });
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

    const dayStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const dayEnd = new Date(dayStart);
    dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);

    const existingRosterWhere: any = {
      companyId,
      rosterDate: Between(dayStart, dayEnd),
    };

    if (shelterId) {
      existingRosterWhere.shelterId = shelterId;
    }

    const existingDailyRoster = await this.nightRosterDailyRepository.findOne({
      where: existingRosterWhere,
    });

    if (existingDailyRoster) {
      throw new BadRequestException("Night Roster attendance already synced for the day");
    }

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

    const shelters = shelterIds.length
      ? await this.shelterRepo.findBy({ id: In(shelterIds) })
      : [];
    const shelterById = new Map(
      shelters.map((shelter) => [shelter.id, shelter]),
    );

    // Get all enrollIds of currently assigned users in these rooms
    const enrollIds = [
      ...new Set(
        rooms.flatMap((room) =>
          (room.beds || [])
            .map((bed: any) => bed.assignedUserId)
            .filter(Boolean)
            .map(String),
        ),
      ),
    ];

    const userMap = new Map<string, StaffUser>();
    if (enrollIds.length > 0) {
      const users = await this.staffUserRepo.find({
        where: { enrollId: In(enrollIds) },
      });
      users.forEach((user) => userMap.set(String(user.enrollId), user));
    }

    const assignments: any[] = [];

    for (const room of rooms) {
      const shelter = room.shelterId ? shelterById.get(room.shelterId) : undefined;
      const activeRoomBeds = (room.beds || []).filter(
        (b: any) => b.status !== "deleted",
      );

      for (const bed of activeRoomBeds) {
        if (!bed.assignedUserId) continue;

        const user = userMap.get(String(bed.assignedUserId));
        const status = "occupied";

        assignments.push({
          roomId: room.id,
          roomNumber: room.roomNumber,
          facilityName: shelter?.name || null,
          unitBed: `${room.roomNumber}/${bed.bedNumber}`,
          bedNumber: bed.bedNumber,
          floor: room.floor ?? null,
          status,
          clientName: bed.assignedClientName || null,
          caresId: user?.icCard || null,
          enrollId: bed.assignedUserId,
          shelterId: room.shelterId,
          assignedAt: now.toISOString(),
        });
      }
    }

    const snapshotData = {
      type: "assigned_24h",
      generatedAt: now.toISOString(),
      totalAssignments: assignments.length,
      assignments: assignments,
    };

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
      // Preserve saved attendance fields from the existing assignments
      const existingAssignments = dailyRoster.data?.assignments || [];
      const existingMap = new Map<string, any>();
      for (const a of existingAssignments) {
        if (a.enrollId != null) {
          existingMap.set(String(a.enrollId), a);
        }
      }

      for (const assignment of assignments) {
        if (assignment.enrollId != null) {
          const existing = existingMap.get(String(assignment.enrollId));
          if (existing) {
            assignment.attendance = existing.attendance;
            assignment.checked = existing.checked;
            assignment.checkedBy = existing.checkedBy;
            assignment.checkedByName = existing.checkedByName;
            assignment.checkedAt = existing.checkedAt;
          }
        }
      }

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
      // Check if targetDate is today (allowing 1 day margin for timezone differences)
      const now = new Date();
      const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const diffDays = Math.abs(dayStart.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000);
      const isToday = diffDays <= 1;

      if (!isToday) {
        throw new BadRequestException("No night roster found for this date. Rosters can only be synced for today.");
      }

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

    const rosters = await qb.getMany();

    for (const roster of rosters) {
      const assignments = roster.data?.assignments || [];
      for (const assignment of assignments) {
        const enrollId = assignment.enrollId;
        if (enrollId == null) continue;

        if (!assignment.checkedAt) {
          assignment.attendance = null;
          assignment.checked = false;
        }
      }
    }

    return rosters;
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

    const assignments = dailyRoster.data?.assignments || [];
    const checks: any[] = [];

    for (const assignment of assignments) {
      const enrollId = assignment.enrollId;
      if (enrollId == null) continue;

      let attendanceStatus = assignment.attendance;

      if (!assignment.checkedAt) {
        attendanceStatus = null;
      }

      checks.push({
        enrollId: Number(enrollId),
        clientName: assignment.clientName || null,
        checked: assignment.checked === true || attendanceStatus === "present",
        status: attendanceStatus === "has_pass" ? "has_pass" : (attendanceStatus || null),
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

    const assignments = dailyRoster.data?.assignments || [];
    const now = new Date().toISOString();

    for (const check of dto.checks) {
      const enrollId = check.enrollId;
      // Find matching assignment in JSON array
      const assignment = assignments.find((a: any) => Number(a.enrollId) === Number(enrollId));
      if (!assignment) continue;

      let status = "absent";
      if (check.checked) {
        status = "present";
      } else {
        // Detect active pass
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

        status = pass ? "has_pass" : "absent";
      }

      assignment.checked = check.checked;
      assignment.attendance = status;
      assignment.checkedBy = checkedBy || null;
      assignment.checkedByName = checkedByName || null;
      assignment.checkedAt = now;
      if (check.clientName) {
        assignment.clientName = check.clientName;
      }
    }

    dailyRoster.data = { ...dailyRoster.data, assignments };
    const savedRoster = await this.nightRosterDailyRepository.save(dailyRoster);

    // Map saved assignments to returned checklist format
    const returnedChecks = (savedRoster.data?.assignments || []).map((assignment: any) => ({
      enrollId: Number(assignment.enrollId),
      clientName: assignment.clientName || null,
      checked: assignment.checked === true || assignment.attendance === "present",
      status: assignment.attendance === "has_pass" ? "has_pass" : (assignment.attendance || null),
    }));

    // Sort by clientName to maintain alphabetical order
    returnedChecks.sort((a, b) =>
      (a.clientName || "").localeCompare(b.clientName || ""),
    );

    return returnedChecks;
  }

  async getSelectionById(id: string): Promise<NightRosterEmployeeSelection | null> {
    return this.selectionRepo.findOne({ where: { id } });
  }

  async getCompanyIdFromEmployeeOrStaff(employeeId: string): Promise<string | null> {
    const employee = await this.employeeRepo.findOne({
      where: { id: employeeId },
      select: ["id", "companyId"],
    });
    if (employee?.companyId) {
      return employee.companyId;
    }
    const staffUser = await this.authUserRepo.findOne({
      where: { id: employeeId, role: "staff" },
      select: ["id", "parentId"],
    });
    return staffUser?.parentId || null;
  }

  async resolveCompanyId(
    user: any,
    companyIdParam?: string,
    shelterIdParam?: string,
    employeeIdParam?: string,
  ): Promise<string> {
    const role = user?.role;
    const customRole = user?.customRole;

    if (isAdminRole(role, customRole)) {
      if (companyIdParam) {
        return companyIdParam;
      }
      if (shelterIdParam) {
        const shelter = await this.shelterRepo.findOne({
          where: { id: shelterIdParam },
          select: ["id", "companyId"],
        });
        if (!shelter) {
          throw new BadRequestException("Shelter not found");
        }
        if (!shelter.companyId) {
          throw new BadRequestException("Company ID not found for this shelter");
        }
        return shelter.companyId;
      }
      if (employeeIdParam) {
        const companyId = await this.getCompanyIdFromEmployeeOrStaff(employeeIdParam);
        if (companyId) {
          return companyId;
        }
      }
      throw new BadRequestException("companyId, shelterId, or employeeId is required for administrative roles");
    }

    const companyId = role === "company" ? user?.userId : user?.companyId;
    if (!companyId) {
      throw new BadRequestException("Company ID not found in token");
    }
    return companyId;
  }
}

