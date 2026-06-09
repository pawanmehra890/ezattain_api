import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, SelectQueryBuilder } from "typeorm";
import { Attendance } from "./entities/attendance.entity";
import { CreateAttendanceDto } from "./dto/create-attendance.dto";
import { BulkCreateAttendanceDto } from "./dto/bulk-create-attendance.dto";
import { Device } from "../devices/entities/device.entity";
import { Room } from "../rooms/entities/room.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { Employee } from "../employees/entities/employee.entity";
import { EmployeeFacility } from "../employees/entities/employee-facility.entity";
import { ClientPass } from "../passes/entities/client-pass.entity";
import { StaffUser } from "../users/entities/user.entity";
import {
  CompanyListScope,
  JwtUserLike,
  buildShelterCompanyIdMap,
  enrichWithCompanyIdFromShelter,
  withCompanyId,
} from "../../common/utils/company-scope.utils";

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);

  constructor(
    @InjectRepository(Attendance)
    private attendanceRepo: Repository<Attendance>,
    @InjectRepository(Device) private deviceRepo: Repository<Device>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(EmployeeFacility)
    private employeeFacilityRepo: Repository<EmployeeFacility>,
    @InjectRepository(ClientPass)
    private clientPassRepo: Repository<ClientPass>,
    @InjectRepository(StaffUser) private staffUserRepo: Repository<StaffUser>,
  ) {}

  /**
   * Resolve which facility a staff user may view.
   * - When a facility is requested (header dropdown), use it only if it's mapped to the
   *   staff in employee_facilities; otherwise fall back to their primary/token facility.
   * - When none is requested, default to the token's primary facility.
   */
  async resolveStaffShelterScope(
    userId?: string,
    tokenShelterId?: string,
    requestedShelterId?: string,
  ): Promise<string | undefined> {
    if (!userId) return tokenShelterId;
    if (requestedShelterId) {
      const allowed = await this.employeeFacilityRepo.count({
        where: { employeId: userId, facilityId: requestedShelterId },
      });
      if (allowed > 0) return requestedShelterId;
    }
    return tokenShelterId;
  }

  private convertBedNumberToLetter(bedNumber: string): string {
    if (!bedNumber) return bedNumber;
    const match = bedNumber.match(/^(.+)-(\d+)$/);
    if (match) {
      const numericSuffix = parseInt(match[2], 10);
      if (numericSuffix >= 1 && numericSuffix <= 26)
        return `${match[1]}-${String.fromCharCode(64 + numericSuffix)}`;
    }
    return bedNumber;
  }

  private normalizeDate(dateStr: string): string {
    if (!dateStr) return dateStr;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
    if (dateStr.includes("/")) {
      const parts = dateStr.split("/");
      if (parts.length === 3) {
        const [p1, p2, year] = [
          parseInt(parts[0]),
          parseInt(parts[1]),
          parseInt(parts[2]),
        ];
        if (p1 > 12)
          return `${year}-${String(p2).padStart(2, "0")}-${String(p1).padStart(2, "0")}`;
        return `${year}-${String(p1).padStart(2, "0")}-${String(p2).padStart(2, "0")}`;
      }
    }
    const date = new Date(dateStr);
    if (!isNaN(date.getTime()))
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return dateStr;
  }

  private getPassFlagForAttendance(
    recordObj: any,
    record: any,
    passes: any[],
    shelterIdStr: string,
  ): "onTime" | "early" | "late" | null {
    let attDate: Date;
    if (recordObj.arriveTime && typeof recordObj.arriveTime === "number")
      attDate = new Date(recordObj.arriveTime);
    else if (recordObj.arriveTimeStr) {
      const m = recordObj.arriveTimeStr
        .trim()
        .match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
      if (!m) return null;
      attDate = new Date(
        parseInt(m[1]),
        parseInt(m[2]) - 1,
        parseInt(m[3]),
        parseInt(m[4]),
        parseInt(m[5]),
        parseInt(m[6]),
      );
    } else return null;

    const attDateStr = `${attDate.getFullYear()}-${String(attDate.getMonth() + 1).padStart(2, "0")}-${String(attDate.getDate()).padStart(2, "0")}`;
    const attTimeMinutes = attDate.getHours() * 60 + attDate.getMinutes();

    for (const pass of passes) {
      const passShelterStr = pass.shelterId?.toString?.() || pass.shelterId;
      if (passShelterStr !== shelterIdStr) continue;
      const passStartStr = pass.startDate.toISOString().substring(0, 10);
      const passEndStr = pass.endDate.toISOString().substring(0, 10);
      if (attDateStr < passStartStr || attDateStr > passEndStr) continue;
      const enrollMatch =
        pass.enrollId != null &&
        record.enrollId != null &&
        Number(pass.enrollId) === Number(record.enrollId);
      if (!enrollMatch) continue;
      const [startH, startM] = (pass.startTime || "00:00")
        .split(":")
        .map(Number);
      const [endH, endM] = (pass.endTime || "23:59").split(":").map(Number);
      const startMinutes = startH * 60 + startM,
        endMinutes = endH * 60 + endM;
      if (attTimeMinutes < startMinutes) return "early";
      if (attTimeMinutes > endMinutes) return "late";
      return "onTime";
    }
    return null;
  }

  async create(
    createAttendanceDto: CreateAttendanceDto,
    user?: JwtUserLike,
  ): Promise<Attendance> {
    if (createAttendanceDto.series && !createAttendanceDto.shelterId) {
      const device = await this.deviceRepo.findOne({
        where: { series: createAttendanceDto.series.trim() },
      });
      if (device?.shelterId) createAttendanceDto.shelterId = device.shelterId;
    }
    const payload = await enrichWithCompanyIdFromShelter(
      this.shelterRepo,
      createAttendanceDto,
      user,
    );
    const existing =
      createAttendanceDto.id != null
        ? await this.attendanceRepo.findOne({
            where: { attendanceId: Number(createAttendanceDto.id) },
          })
        : null;
    if (existing) {
      Object.assign(existing, payload);
      return this.attendanceRepo.save(existing);
    }
    return this.attendanceRepo.save(
      this.attendanceRepo.create(payload as any),
    ) as unknown as Promise<Attendance>;
  }

  async bulkCreate(
    bulkCreateDto: BulkCreateAttendanceDto,
    // Accept pre-built maps from cron service to avoid redundant DB fetch per page
    prebuiltMaps?: {
      seriesToShelter: Map<string, string>;
      seriesToMachine: Map<string, string>;
    },
    user?: JwtUserLike,
  ) {
    // Only hit the DB if the caller didn't pass pre-built maps
    let seriesToShelter: Map<string, string>;
    let seriesToMachine: Map<string, string>;
    if (prebuiltMaps) {
      seriesToShelter = prebuiltMaps.seriesToShelter;
      seriesToMachine = prebuiltMaps.seriesToMachine;
    } else {
      const devices = await this.deviceRepo.find();
      seriesToShelter = new Map(
        devices
          .filter((d) => d.series && d.shelterId)
          .map((d) => [d.series, d.shelterId]),
      );
      seriesToMachine = new Map(
        devices
          .filter((d) => d.series && d.machineType)
          .map((d) => [d.series, d.machineType as string]),
      );
    }

    const results = { created: 0, updated: 0, errors: [] as string[] };
    if (!bulkCreateDto.rows.length)
      return { message: "No records to process", results };

    // Resolve shelterId from series map for rows missing it
    const rows = bulkCreateDto.rows.map((data) => {
      if (data.series && !data.shelterId) {
        const s = seriesToShelter.get(data.series.trim());
        if (s) data.shelterId = s;
      }
      return data;
    });

    // ── Client-only filter ───────────────────────────────────────────────────
    // Only save attendance for enrollIds that exist as a StaffUser (client) in
    // our system, scoped to the same shelterId. Records from Yunatt whose
    // enrollId has no matching client are silently dropped.
    const uniqueEnrollIds = [
      ...new Set(rows.map((r) => r.enrollId).filter((v) => v != null)),
    ] as number[];
    const uniqueShelterIds = [
      ...new Set(rows.map((r) => r.shelterId).filter(Boolean)),
    ] as string[];
    const shelterCompanyMap = await buildShelterCompanyIdMap(
      this.shelterRepo,
      uniqueShelterIds,
    );
    const defaultCompanyId =
      user?.role === "company" && user.userId ? user.userId : undefined;

    const knownEnrollIds = new Set<number>();
    if (uniqueEnrollIds.length > 0) {
      const qb = this.staffUserRepo
        .createQueryBuilder("u")
        .select("u.enrollId")
        .where("CAST(u.enrollId AS INTEGER) IN (:...enrollIds)", {
          enrollIds: uniqueEnrollIds,
        });
      if (uniqueShelterIds.length > 0) {
        qb.andWhere("u.shelterId IN (:...shelterIds)", {
          shelterIds: uniqueShelterIds,
        });
      }
      const matched = await qb.getMany();
      matched.forEach((u) => {
        const n = parseInt(u.enrollId!, 10);
        if (!isNaN(n)) knownEnrollIds.add(n);
      });
    }

    const beforeFilter = rows.length;
    const filteredRows = rows.filter(
      (r) => r.enrollId != null && knownEnrollIds.has(Number(r.enrollId)),
    );
    const skipped = beforeFilter - filteredRows.length;
    if (skipped > 0) {
      this.logger.log(
        `[bulkCreate] Skipped ${skipped} Yunatt records — enrollId not found in our clients.`,
      );
    }
    // ── End client-only filter ───────────────────────────────────────────────

    // Split rows into those with a known attendanceId (update candidates) and new ones
    const withId = filteredRows.filter((r) => r.id != null);
    const withoutId = filteredRows.filter((r) => r.id == null);

    // Bulk upsert rows that have an id using TypeORM upsert (single SQL statement)
    if (withId.length > 0) {
      try {
        // Map DTO (field: id) → entity (field: attendanceId). Explicitly omit the DTO `id`
        // field so TypeORM doesn't try to write it to the UUID primary key column.
        const insertValues = await Promise.all(
          withId.map(async (r) => {
            const { id, ...rest } = r as any;
            const enriched = await enrichWithCompanyIdFromShelter(
              this.shelterRepo,
              rest,
              user,
              shelterCompanyMap,
            );
            const companyId =
              enriched.companyId ||
              defaultCompanyId ||
              (rest.shelterId
                ? shelterCompanyMap.get(rest.shelterId)
                : undefined);
            return withCompanyId(
              { ...enriched, attendanceId: Number(id) },
              companyId,
            );
          }),
        );
        await this.attendanceRepo
          .createQueryBuilder()
          .insert()
          .into("attendance")
          .values(insertValues)
          .orUpdate(
            // columns to update on conflict — all mutable fields
            [
              "staffId",
              "staffNumber",
              "enrollId",
              "staffName",
              "type",
              "arriveTime",
              "arriveTimeStr",
              "series",
              "mode",
              "inout",
              "event",
              "shelterId",
              "company_id",
              "temperature",
              "deptId",
              "deptName",
              "remark",
              "checkpointId",
              "longitude",
              "latitude",
              "address",
              "customerId",
            ],
            // conflict target — matches the @Unique('uq_attendance_attendance_id') constraint
            ["attendanceId"],
          )
          .execute();
        results.created += withId.length; // counts as created (new) or updated (conflict) — both save correctly
      } catch (error) {
        this.logger.error(`Bulk upsert error: ${error.message}`);
        results.errors.push(`Bulk upsert error: ${error.message}`);
      }
    }

    // Insert genuinely new rows (no id) individually — rare case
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
        await this.attendanceRepo.save(
          this.attendanceRepo.create(withCompanyId(enriched, companyId) as any),
        );
        results.created++;
      } catch (error) {
        results.errors.push(`Error inserting record: ${error.message}`);
      }
    }

    return { message: "Attendance records processed successfully", results };
  }

  /** Apply company/shelter access rules for attendance queries. */
  private async applyAttendanceAccessScope(
    qb: SelectQueryBuilder<Attendance>,
    scope: CompanyListScope,
  ): Promise<void> {
    if (scope.companyId && scope.shelterId) {
      qb.andWhere("a.companyId = :companyId", { companyId: scope.companyId });
      const seriesList = (
        await this.deviceRepo.find({ where: { shelterId: scope.shelterId } })
      )
        .map((d) => d.series)
        .filter(Boolean);
      if (seriesList.length > 0) {
        qb.andWhere(
          "(a.shelterId = :shelterId OR a.series IN (:...seriesList))",
          { shelterId: scope.shelterId, seriesList },
        );
      } else {
        qb.andWhere("a.shelterId = :shelterId", { shelterId: scope.shelterId });
      }
    } else if (scope.companyId) {
      qb.andWhere("a.companyId = :companyId", { companyId: scope.companyId });
    } else if (scope.shelterId) {
      const seriesList = (
        await this.deviceRepo.find({ where: { shelterId: scope.shelterId } })
      )
        .map((d) => d.series)
        .filter(Boolean);
      if (seriesList.length > 0) {
        qb.andWhere(
          "(a.shelterId = :shelterId OR a.series IN (:...seriesList))",
          { shelterId: scope.shelterId, seriesList },
        );
      } else {
        qb.andWhere("a.shelterId = :shelterId", { shelterId: scope.shelterId });
      }
    }
  }

  /** Resolve all active shelter IDs belonging to a company user */
  async getCompanyShelterIds(companyId: string): Promise<string[]> {
    const shelters = await this.shelterRepo.find({
      where: { companyId, isDeleted: false },
      select: ["id"],
    });
    return shelters.map((s) => s.id);
  }

  /** When no date range is sent, limit scan to recent rows (major list perf win). */
  private static readonly DEFAULT_LIST_DAYS = 90;

  private applyDefaultListDateWindow(
    qb: SelectQueryBuilder<Attendance>,
    filters: { startDate?: string; endDate?: string },
  ): { applied: boolean; startDate?: string; endDate?: string } {
    if (filters.startDate && filters.endDate) return { applied: false };
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - AttendanceService.DEFAULT_LIST_DAYS);
    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const startDate = fmt(start);
    const endDate = fmt(end);
    qb.andWhere(
      "a.arriveTimeStr >= :defaultStart AND a.arriveTimeStr <= :defaultEnd",
      {
        defaultStart: `${startDate} 00:00:00`,
        defaultEnd: `${endDate} 23:59:59`,
      },
    );
    return { applied: true, startDate, endDate };
  }

  private applyRemarkFilters(
    qb: SelectQueryBuilder<Attendance>,
    filters: { meals?: boolean; atten?: boolean; remark?: string },
  ): void {
    const normalizedRemark = filters.remark?.trim();
    const validRemarks = ["breakfast", "lunch", "dinner", "curfew"];
    if (
      normalizedRemark &&
      validRemarks.includes(normalizedRemark.toLowerCase())
    ) {
      qb.andWhere("a.remark ILIKE :remark", {
        remark: `%${normalizedRemark}%`,
      });
    } else if (filters.meals) {
      qb.andWhere(
        `(LOWER(a.remark) LIKE '%breakfast%' OR LOWER(a.remark) LIKE '%lunch%' OR LOWER(a.remark) LIKE '%dinner%' OR LOWER(d.machineFor) = 'meals' OR LOWER(d.machineFor) = 'meal')`,
      );
    } else if (filters.atten) {
      qb.andWhere(
        `(a.remark IS NULL OR TRIM(a.remark) = '' OR (LOWER(a.remark) NOT LIKE '%breakfast%' AND LOWER(a.remark) NOT LIKE '%lunch%' AND LOWER(a.remark) NOT LIKE '%dinner%'))`,
      );
      qb.andWhere(
        `(d.machineFor IS NULL OR (LOWER(d.machineFor) != 'meals' AND LOWER(d.machineFor) != 'meal'))`,
      );
    }
  }

  private async buildEnrollIdToBedMap(
    enrollIds: number[],
    opts: { shelterId?: string; shelterIds?: string[]; roomId?: string },
  ): Promise<
    Map<
      number,
      { roomNumber: string; bedNumber: string; roomId: string; floor: number }
    >
  > {
    const map = new Map<
      number,
      { roomNumber: string; bedNumber: string; roomId: string; floor: number }
    >();
    if (!enrollIds.length) return map;
    const enrollSet = new Set(enrollIds);

    const roomQb = this.roomRepo
      .createQueryBuilder("r")
      .select(["r.id", "r.roomNumber", "r.floor", "r.beds"]);
    if (opts.shelterId)
      roomQb.andWhere("r.shelterId = :shelterId", {
        shelterId: opts.shelterId,
      });
    else if (opts.shelterIds?.length)
      roomQb.andWhere("r.shelterId IN (:...shelterIds)", {
        shelterIds: opts.shelterIds,
      });
    if (opts.roomId) roomQb.andWhere("r.id = :roomId", { roomId: opts.roomId });

    const rooms = await roomQb.getMany();
    for (const r of rooms) {
      for (const b of r.beds || []) {
        const eid = b.assignedUserId != null ? Number(b.assignedUserId) : NaN;
        if (!isNaN(eid) && enrollSet.has(eid)) {
          map.set(eid, {
            roomNumber: r.roomNumber,
            bedNumber: b.bedNumber,
            roomId: r.id,
            floor: r.floor,
          });
        }
      }
    }
    return map;
  }

  async findAll(filters: {
    page?: number;
    limit?: number;
    shelterId?: string;
    shelterIds?: string[];
    companyId?: string;
    startDate?: string;
    endDate?: string;
    machineType?: string;
    machineFor?: string;
    enrollId?: number;
    clientName?: string;
    checkIn?: number;
    series?: string;
    bedNumber?: string;
    roomId?: string;
    source?: string;
    atten?: boolean;
    meals?: boolean;
    remark?: string;
    roomNumber?: string;
    event?: string;
    sortBy?: string;
    sortOrder?: "ASC" | "DESC";
    cardId?: string;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 10;
    const qb = this.attendanceRepo.createQueryBuilder("a");
    qb.leftJoin(Device, "d", "d.series = a.series");

    const effectiveShelterId = filters.shelterId;
    const effectiveShelterIds = filters.shelterIds;
    const companyId = filters.companyId;

    // Scope: prefer shelterId index (fast) over shelterId OR series OR subqueries
    if (companyId && effectiveShelterId) {
      qb.andWhere("a.shelterId = :shelterId", {
        shelterId: effectiveShelterId,
      });
    } else if (companyId) {
      qb.andWhere(
        '(a.companyId = :companyId OR a.shelterId IN (SELECT s.id::text FROM shelters s WHERE s.company_id::text = :companyId AND s."isDeleted" = false))',
        { companyId },
      );
    } else if (effectiveShelterId) {
      qb.andWhere("a.shelterId = :shelterId", {
        shelterId: effectiveShelterId,
      });
    } else if (effectiveShelterIds?.length) {
      qb.andWhere("a.shelterId IN (:...shelterIds)", {
        shelterIds: effectiveShelterIds,
      });
    }

    if (filters.source)
      qb.andWhere("a.source = :source", { source: filters.source });
    if (filters.enrollId)
      qb.andWhere("a.enrollId = :enrollId", { enrollId: filters.enrollId });
    if (filters.clientName)
      qb.andWhere("a.staffName ILIKE :clientName", {
        clientName: `%${filters.clientName}%`,
      });
    if (filters.series)
      qb.andWhere("a.series = :series", { series: filters.series.trim() });
    if (filters.checkIn !== undefined)
      qb.andWhere("a.inout = :inout", { inout: filters.checkIn });
    if (filters.roomNumber)
      qb.andWhere("a.roomNumber ILIKE :roomNumber", {
        roomNumber: `%${filters.roomNumber}%`,
      });
    if (filters.cardId) {
      qb.andWhere(
        `a.enrollId IN (SELECT CAST(u."enrollId" AS INTEGER) FROM staff_users u WHERE u."icCard" ILIKE :cardId AND u."enrollId" IS NOT NULL AND u."enrollId" ~ '^[0-9]+$')`,
        { cardId: `%${filters.cardId.trim()}%` },
      );
    }

    if (filters.event) {
      const eventValues = filters.event
        .split(",")
        .map((e) => parseInt(e.trim(), 10))
        .filter((e) => !isNaN(e));
      if (eventValues.length > 0)
        qb.andWhere("a.event IN (:...eventValues)", { eventValues });
    }

    this.applyRemarkFilters(qb, filters);

    if (filters.bedNumber) {
      const nb = filters.bedNumber.trim();
      const roomQb = this.roomRepo.createQueryBuilder("r").select(["r.beds"]);
      if (filters.shelterId)
        roomQb.andWhere("r.shelterId = :shelterId", {
          shelterId: filters.shelterId,
        });
      else if (filters.shelterIds?.length)
        roomQb.andWhere("r.shelterId IN (:...shelterIds)", {
          shelterIds: filters.shelterIds,
        });
      if (filters.roomId)
        roomQb.andWhere("r.id = :roomId", { roomId: filters.roomId });
      const rooms = await roomQb.getMany();
      const enrollIds: number[] = [];
      rooms.forEach((r) =>
        (r.beds || []).forEach((b: any) => {
          if (
            b.bedNumber?.trim().toLowerCase() === nb.toLowerCase() &&
            b.assignedUserId != null
          ) {
            enrollIds.push(Number(b.assignedUserId));
          }
        }),
      );
      if (enrollIds.length > 0) {
        qb.andWhere(
          "(a.enrollId IN (:...enrollIds) OR (a.source = :manual AND a.bedNumber ILIKE :bn))",
          {
            enrollIds,
            manual: "manual",
            bn: nb,
          },
        );
      } else {
        qb.andWhere("a.source = :manual AND a.bedNumber ILIKE :bn", {
          manual: "manual",
          bn: nb,
        });
      }
    }

    if (filters.startDate && filters.endDate) {
      const s = this.normalizeDate(filters.startDate);
      const e = this.normalizeDate(filters.endDate);
      qb.andWhere("a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end", {
        start: `${s} 00:00:00`,
        end: `${e} 23:59:59`,
      });
    }

    const defaultDateRange = this.applyDefaultListDateWindow(qb, filters);

    const ATTENDANCE_SORT_COLS: Record<string, string> = {
      arriveTime: "a.arriveTime",
      arriveTimeStr: "a.arriveTimeStr",
      staffName: "a.staffName",
      roomNumber: "a.roomNumber",
      inout: "a.inout",
      series: "a.series",
      enrollId: "a.enrollId",
      remark: "a.remark",
    };
    const sortDir = filters.sortOrder === "ASC" ? "ASC" : "DESC";
    if (filters.sortBy === "roomNumber") {
      qb.orderBy(
        `CAST(NULLIF(regexp_replace(a.roomNumber, '\\D', '', 'g'), '') AS INTEGER)`,
        sortDir,
        "NULLS LAST",
      ).addOrderBy("a.roomNumber", sortDir);
    } else {
      const sortCol =
        ATTENDANCE_SORT_COLS[filters.sortBy || ""] || "a.arriveTime";
      qb.orderBy(sortCol, sortDir);
    }

    const [rows, total] = await Promise.all([
      qb
        .clone()
        .skip((page - 1) * limit)
        .take(limit)
        .getMany(),
      qb.getCount(),
    ]);

    if (rows.length === 0) {
      return {
        total,
        rows: [],
        timezone: {
          filter: "UTC",
          note: "Date filtering uses UTC timestamps.",
          ...(defaultDateRange.applied
            ? {
                defaultDateRange: {
                  days: AttendanceService.DEFAULT_LIST_DAYS,
                  ...defaultDateRange,
                },
              }
            : {}),
        },
      };
    }

    const pageSeriesList = [
      ...new Set(rows.map((r) => r.series).filter(Boolean)),
    ] as string[];
    const pageEnrollIds = [
      ...new Set(rows.map((r) => r.enrollId).filter(Boolean)),
    ] as number[];
    const pageShelterIds = [
      ...new Set(rows.map((r) => r.shelterId).filter(Boolean)),
    ] as string[];

    const [devices, enrollIdToBed, shelters, passesForFlag, staffUsersForCard] =
      await Promise.all([
        pageSeriesList.length > 0
          ? (() => {
              const deviceQb = this.deviceRepo
                .createQueryBuilder("d")
                .select([
                  "d.series",
                  "d.name",
                  "d.machineType",
                  "d.machineFor",
                  "d.location",
                ])
                .where("d.series IN (:...pageSeriesList)", { pageSeriesList });
              if (filters.machineFor)
                deviceQb.andWhere("d.machineFor ILIKE :machineFor", {
                  machineFor: filters.machineFor,
                });
              return deviceQb.getMany();
            })()
          : Promise.resolve([]),
        this.buildEnrollIdToBedMap(pageEnrollIds, {
          shelterId: filters.shelterId,
          shelterIds: filters.shelterIds,
          roomId: filters.roomId,
        }),
        pageShelterIds.length > 0
          ? this.shelterRepo
              .createQueryBuilder("s")
              .select(["s.id", "s.name", "s.code"])
              .where("s.id IN (:...pageShelterIds)", { pageShelterIds })
              .getMany()
          : Promise.resolve([]),
        pageShelterIds.length > 0 && pageEnrollIds.length > 0
          ? this.clientPassRepo
              .createQueryBuilder("p")
              .where("p.shelterId IN (:...pageShelterIds)", { pageShelterIds })
              .andWhere("p.enrollId IN (:...pageEnrollIds)", { pageEnrollIds })
              .getMany()
          : Promise.resolve([]),
        pageEnrollIds.length > 0
          ? this.staffUserRepo
              .createQueryBuilder("u")
              .select(["u.enrollId", "u.icCard"])
              .where("CAST(u.enrollId AS INTEGER) IN (:...pageEnrollIds)", {
                pageEnrollIds,
              })
              .andWhere("u.enrollId ~ '^[0-9]+$'")
              .getMany()
          : Promise.resolve([]),
      ]);

    const enrollIdToCardMap = new Map<number, string>();
    staffUsersForCard.forEach((u) => {
      const eid = u.enrollId ? parseInt(u.enrollId, 10) : NaN;
      if (!isNaN(eid) && u.icCard) {
        enrollIdToCardMap.set(eid, u.icCard);
      }
    });

    const deviceMap = new Map<string, any>();
    devices.forEach((d) => {
      if (d.series) {
        deviceMap.set(d.series.trim(), {
          machineName: d.name,
          machineType: d.machineType,
          machineFor: d.machineFor,
          location: d.location,
        });
      }
    });

    const shelterMap = new Map<
      string,
      { name: string; code?: string | null }
    >();
    shelters.forEach((s) =>
      shelterMap.set(s.id, { name: s.name, code: s.code }),
    );

    const enriched = rows
      .map((record) => {
        const obj: any = { ...record };
        // Reconstruct arriveTime from arriveTimeStr if missing.
        // Parse as LOCAL time (no UTC offset) — arriveTimeStr is already wall-clock time.
        if (obj.arriveTimeStr && !obj.arriveTime) {
          const parts = obj.arriveTimeStr
            .trim()
            .match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
          if (parts) {
            obj.arriveTime = new Date(
              parseInt(parts[1]),
              parseInt(parts[2]) - 1,
              parseInt(parts[3]),
              parseInt(parts[4]),
              parseInt(parts[5]),
              parseInt(parts[6]),
            ).getTime();
          }
        }
        delete obj.machineType;
        if (record.series) {
          const di = deviceMap.get(record.series.trim());
          if (di) {
            obj.machineName = di.machineName;
            // Use device machineType if set; otherwise derive from inout (0 = arrival, 1 = departure)
            obj.machineType =
              di.machineType || (record.inout === 0 ? "arrival" : "departure");
            obj.machineFor = di.machineFor;
            obj.machineLocation = di.location;
          } else {
            // Device not in map — still derive from inout
            obj.machineType = record.inout === 0 ? "arrival" : "departure";
          }
        } else if (record.source === "manual") {
          obj.machineName = "Manual Entry";
          obj.machineType = record.inout === 0 ? "arrival" : "departure";
          obj.machineFor = null;
          obj.machineLocation = null;
        } else {
          // No series and not manual — derive from inout
          obj.machineType = record.inout === 0 ? "arrival" : "departure";
        }
        if (record.enrollId) {
          const cardId = enrollIdToCardMap.get(record.enrollId) || null;
          obj.cardId = cardId;
          obj.caresId = cardId;
          if (
            record.source === "manual" &&
            record.roomNumber &&
            record.bedNumber
          ) {
            obj.assignedRoomNumber = record.roomNumber;
            obj.assignedBedNumber = this.convertBedNumberToLetter(
              record.bedNumber,
            );
          } else {
            const bi = enrollIdToBed.get(record.enrollId);
            if (bi) {
              obj.assignedRoomNumber = bi.roomNumber;
              obj.assignedBedNumber = this.convertBedNumberToLetter(
                bi.bedNumber,
              );
              obj.roomId = bi.roomId;
              obj.floor = bi.floor;
            }
          }
        } else {
          obj.cardId = null;
          obj.caresId = null;
        }
        obj.source = record.source || "automatic";
        obj.isManual = record.source === "manual";
        obj.entryType = record.source === "manual" ? "Manual" : "Automatic";
        const shelter = record.shelterId
          ? shelterMap.get(record.shelterId)
          : null;
        const shelterName = shelter?.name ?? null;
        obj.shelterName = shelterName;
        obj.shelterCode = shelter?.code ?? null;
        if (record.source === "manual")
          obj.createdBy = shelterName
            ? `${shelterName} (shelter)`
            : record.createdByName || "Unknown";
        obj.passFlag = this.getPassFlagForAttendance(
          obj,
          record,
          passesForFlag,
          record.shelterId || "",
        );
        return obj;
      })
      .filter((obj) => {
        if (filters.machineFor && obj.source !== "manual") {
          if (
            !obj.machineFor ||
            obj.machineFor.toLowerCase() !== filters.machineFor.toLowerCase()
          )
            return false;
        }
        if (filters.machineType) {
          if (obj.source === "manual") {
            if (filters.machineType === "arrival" && obj.inout !== 0)
              return false;
            if (filters.machineType === "departure" && obj.inout !== 1)
              return false;
          } else {
            if (
              !obj.machineType ||
              obj.machineType.toLowerCase() !==
                filters.machineType.toLowerCase()
            )
              return false;
          }
        }
        return true;
      });

    return {
      total,
      rows: enriched,
      timezone: {
        filter: "UTC",
        note: defaultDateRange.applied
          ? `No date range provided — showing last ${AttendanceService.DEFAULT_LIST_DAYS} days.`
          : "Date filtering uses UTC timestamps.",
        ...(defaultDateRange.applied
          ? {
              defaultDateRange: {
                days: AttendanceService.DEFAULT_LIST_DAYS,
                ...defaultDateRange,
              },
            }
          : {}),
      },
    };
  }

  async findByStaffId(staffId: number, scope: CompanyListScope = {}) {
    const qb = this.attendanceRepo
      .createQueryBuilder("a")
      .where("a.staffId = :staffId", { staffId })
      .orderBy("a.arriveTimeStr", "DESC");
    await this.applyAttendanceAccessScope(qb, scope);
    return qb.getMany();
  }

  async findByStaffNumber(staffNumber: string, scope: CompanyListScope = {}) {
    const qb = this.attendanceRepo
      .createQueryBuilder("a")
      .where("a.staffNumber = :staffNumber", { staffNumber })
      .orderBy("a.arriveTimeStr", "DESC");
    await this.applyAttendanceAccessScope(qb, scope);
    return qb.getMany();
  }

  async findByDateRange(
    startDate: string,
    endDate: string,
    scope: CompanyListScope = {},
  ) {
    const qb = this.attendanceRepo
      .createQueryBuilder("a")
      .where("a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end", {
        start: startDate,
        end: endDate,
      })
      .orderBy("a.arriveTimeStr", "DESC");
    await this.applyAttendanceAccessScope(qb, scope);
    return qb.getMany();
  }

  async findByCustomerId(customerId: number, scope: CompanyListScope = {}) {
    const qb = this.attendanceRepo
      .createQueryBuilder("a")
      .where("a.customerId = :customerId", { customerId })
      .orderBy("a.arriveTimeStr", "DESC");
    await this.applyAttendanceAccessScope(qb, scope);
    return qb.getMany();
  }

  async backfillShelterIds() {
    const devices = await this.deviceRepo.find();
    const seriesToShelter = new Map(
      devices
        .filter((d) => d.series && d.shelterId)
        .map((d) => [d.series.trim(), d.shelterId]),
    );
    const records = await this.attendanceRepo
      .createQueryBuilder("a")
      .where("a.series IS NOT NULL AND a.series != :empty", { empty: "" })
      .andWhere("(a.shelterId IS NULL)")
      .getMany();
    let updated = 0,
      skipped = 0;
    const skippedSeries = new Set<string>();
    for (const record of records) {
      const shelterId = seriesToShelter.get(record.series?.trim() ?? "");
      if (shelterId) {
        record.shelterId = shelterId;
        await this.attendanceRepo.save(record);
        updated++;
      } else {
        skippedSeries.add(record.series || "");
        skipped++;
      }
    }
    return {
      message: "Backfill completed",
      totalRecords: records.length,
      updated,
      skipped,
      skippedSeries: Array.from(skippedSeries),
    };
  }

  async getAttendanceReport(filters: {
    page?: number;
    limit?: number;
    companyId?: string;
    shelterId?: string;
    enrollId?: number;
    clientName?: string;
    machineType?: string;
    machineFor?: string;
    checkIn?: number;
    series?: string;
    startDate?: string;
    endDate?: string;
    cardId?: string;
  }) {
    const page = filters.page || 1,
      limit = filters.limit || 50;
    const qb = this.attendanceRepo.createQueryBuilder("a");
    const scope: CompanyListScope = {
      companyId: filters.companyId,
      shelterId: filters.shelterId,
    };

    if (scope.companyId && scope.shelterId) {
      await this.applyAttendanceAccessScope(qb, scope);
    } else if (scope.companyId) {
      qb.andWhere("a.companyId = :companyId", { companyId: scope.companyId });
    } else if (scope.shelterId) {
      const deviceQb = this.deviceRepo
        .createQueryBuilder("d")
        .select("d.series")
        .where("d.shelterId = :shelterId", { shelterId: scope.shelterId });
      if (filters.machineType)
        deviceQb.andWhere("d.machineType = :machineType", {
          machineType: filters.machineType,
        });
      if (filters.machineFor)
        deviceQb.andWhere("d.machineFor = :machineFor", {
          machineFor: filters.machineFor,
        });
      const devices = await deviceQb.getMany();
      const seriesList = devices.map((d) => d.series).filter(Boolean);
      if (seriesList.length > 0 && (filters.machineFor || filters.machineType))
        qb.andWhere("a.series IN (:...seriesList)", { seriesList });
      else if (seriesList.length > 0)
        qb.andWhere(
          "(a.shelterId = :shelterId OR a.series IN (:...seriesList))",
          { shelterId: scope.shelterId, seriesList },
        );
      else
        qb.andWhere("a.shelterId = :shelterId", { shelterId: scope.shelterId });
    }

    if (filters.enrollId)
      qb.andWhere("a.enrollId = :enrollId", { enrollId: filters.enrollId });
    if (filters.clientName)
      qb.andWhere("a.staffName ILIKE :cn", { cn: `%${filters.clientName}%` });
    if (filters.series)
      qb.andWhere("a.series = :series", { series: filters.series.trim() });
    if (filters.cardId) {
      qb.andWhere(
        `a.enrollId IN (SELECT CAST(u."enrollId" AS INTEGER) FROM staff_users u WHERE u."icCard" ILIKE :cardId AND u."enrollId" IS NOT NULL AND u."enrollId" ~ '^[0-9]+$')`,
        { cardId: `%${filters.cardId.trim()}%` },
      );
    }
    if (filters.checkIn !== undefined)
      qb.andWhere("a.inout = :inout", { inout: filters.checkIn });
    if (filters.startDate && filters.endDate) {
      const s = this.normalizeDate(filters.startDate),
        e = this.normalizeDate(filters.endDate);
      qb.andWhere("a.arriveTimeStr >= :start AND a.arriveTimeStr <= :end", {
        start: `${s} 00:00:00`,
        end: `${e} 23:59:59`,
      });
    }

    qb.orderBy("a.arriveTimeStr", "DESC")
      .skip((page - 1) * limit)
      .take(limit);
    const [rows, total] = await qb.getManyAndCount();

    // Enrich with device info + bed assignments
    const seriesList = [...new Set(rows.map((r) => r.series).filter(Boolean))];
    const deviceMap = new Map<string, any>();
    if (seriesList.length > 0) {
      (
        await this.deviceRepo
          .createQueryBuilder("d")
          .where("d.series IN (:...seriesList)", { seriesList })
          .getMany()
      ).forEach((d) => {
        if (d.series)
          deviceMap.set(d.series.trim(), {
            machineName: d.name,
            machineType: d.machineType,
            machineFor: d.machineFor,
            location: d.location,
          });
      });
    }
    const enrollIds = [...new Set(rows.map((r) => r.enrollId).filter(Boolean))];
    const enrollIdToBed = new Map<number, any>();
    const enrollIdToCardMap = new Map<number, string>();

    const promises: Promise<any>[] = [];

    if (enrollIds.length > 0) {
      const roomQb = this.roomRepo.createQueryBuilder("r");
      if (filters.shelterId)
        roomQb.andWhere("r.shelterId = :shelterId", {
          shelterId: filters.shelterId,
        });
      promises.push(
        roomQb.getMany().then((rooms) => {
          rooms.forEach((r) =>
            (r.beds || []).forEach((b: any) => {
              const eid =
                b.assignedUserId != null ? Number(b.assignedUserId) : NaN;
              if (!isNaN(eid) && enrollIds.includes(eid))
                enrollIdToBed.set(eid, {
                  roomNumber: r.roomNumber,
                  bedNumber: b.bedNumber,
                });
            }),
          );
        }),
      );

      promises.push(
        this.staffUserRepo
          .createQueryBuilder("u")
          .select(["u.enrollId", "u.icCard"])
          .where("CAST(u.enrollId AS INTEGER) IN (:...enrollIds)", {
            enrollIds,
          })
          .andWhere("u.enrollId ~ '^[0-9]+$'")
          .getMany()
          .then((users) => {
            users.forEach((u) => {
              const eid = u.enrollId ? parseInt(u.enrollId, 10) : NaN;
              if (!isNaN(eid) && u.icCard) {
                enrollIdToCardMap.set(eid, u.icCard);
              }
            });
          }),
      );
    }

    if (promises.length > 0) {
      await Promise.all(promises);
    }

    const enriched = rows
      .map((record) => {
        const obj: any = { ...record };
        delete obj.machineType;
        if (record.series) {
          const di = deviceMap.get(record.series.trim());
          if (di) {
            obj.machineName = di.machineName;
            obj.machineType =
              di.machineType || (record.inout === 0 ? "arrival" : "departure");
            obj.machineFor = di.machineFor;
            obj.machineLocation = di.location;
          } else {
            obj.machineType = record.inout === 0 ? "arrival" : "departure";
          }
        } else {
          obj.machineType = record.inout === 0 ? "arrival" : "departure";
        }
        if (record.enrollId) {
          const cardId = enrollIdToCardMap.get(record.enrollId) || null;
          obj.cardId = cardId;
          obj.caresId = cardId;
          const bi = enrollIdToBed.get(record.enrollId);
          if (bi) {
            obj.assignedRoomNumber = bi.roomNumber;
            obj.assignedBedNumber = bi.bedNumber;
          }
        } else {
          obj.cardId = null;
          obj.caresId = null;
        }
        return obj;
      })
      .filter((obj) => {
        if (
          filters.machineType &&
          (!obj.machineType ||
            obj.machineType.toLowerCase() !== filters.machineType.toLowerCase())
        )
          return false;
        return true;
      });

    return {
      total,
      page,
      limit,
      rows: enriched,
      filters: {
        enrollId: filters.enrollId,
        clientName: filters.clientName,
        machineType: filters.machineType,
        series: filters.series,
        startDate: filters.startDate,
        endDate: filters.endDate,
        cardId: filters.cardId,
      },
    };
  }

  async checkDeviceSeriesMapping(series: string, shelterId?: string) {
    const device = await this.deviceRepo.findOne({ where: { series } });
    const sample = await this.attendanceRepo.find({
      where: { series },
      take: 5,
    });
    return {
      series,
      deviceFound: !!device,
      deviceShelterId: device?.shelterId,
      requestedShelterId: shelterId,
      matches: device?.shelterId === shelterId,
      attendanceCount: await this.attendanceRepo.count({ where: { series } }),
      sampleAttendance: sample.map((a) => ({
        id: a.id,
        staffName: a.staffName,
        series: a.series,
        shelterId: a.shelterId,
      })),
    };
  }
}
