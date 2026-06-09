import { Injectable, BadRequestException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ClientPass } from "./entities/client-pass.entity";
import { Client } from "../clients/entities/client.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { CreateClientPassDto } from "./dto/create-client-pass.dto";

export interface PassAttendanceDay {
  date: string;
  status: "onTime" | "late";
}
export interface PassAttendanceStatus {
  perDay: PassAttendanceDay[];
  onTimeCount: number;
  lateCount: number;
  attendanceStatus: "onTime" | "late" | "partial";
}

/**
 * Convert a wall-clock "YYYY-MM-DD" + "HH:mm" in a given IANA timezone to a UTC Date.
 * Uses the Intl offset trick: parse as UTC-assumed, then correct by the tz offset at that moment.
 */
function wallClockToUtc(date: string, time: string, tz: string): Date {
  const localStr = `${date}T${time}:00`;
  // Step 1: treat localStr as UTC to get a reference epoch
  const utcAssumed = new Date(localStr + "Z");
  // Step 2: ask Intl what the wall clock reads in `tz` at that UTC epoch
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(utcAssumed);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const h = g("hour") === "24" ? "00" : g("hour");
  const tzWall = new Date(
    `${g("year")}-${g("month")}-${g("day")}T${h}:${g("minute")}:${g("second")}Z`,
  );
  // Step 3: offset = utcAssumed - tzWall; actual UTC = utcAssumed - offset
  const offsetMs = tzWall.getTime() - utcAssumed.getTime();
  return new Date(utcAssumed.getTime() - offsetMs);
}

function isPassExpired(endDate: Date): boolean {
  return Date.now() > new Date(endDate).getTime();
}

function addIsExpired(pass: any): any {
  return { ...pass, isExpired: isPassExpired(pass.endDate) };
}

@Injectable()
export class PassesService {
  constructor(
    @InjectRepository(ClientPass) private passRepo: Repository<ClientPass>,
    @InjectRepository(Client) private clientRepo: Repository<Client>,
    @InjectRepository(Attendance)
    private attendanceRepo: Repository<Attendance>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
  ) {}

  private async getShelterTimezone(shelterId: string): Promise<string> {
    const shelter = await this.shelterRepo.findOne({
      where: { id: shelterId },
      select: ["timezone"],
    });
    return shelter?.timezone || "America/New_York";
  }

  private async getAttendanceStatusForPass(
    pass: { startDate: Date; endDate: Date; enrollId?: number },
    clientFullName: string | null | undefined,
    shelterId: string,
  ): Promise<PassAttendanceStatus | null> {
    const hasEnrollId = pass.enrollId != null && !isNaN(Number(pass.enrollId));
    const hasName =
      clientFullName &&
      typeof clientFullName === "string" &&
      clientFullName.trim().length > 0;
    if (!hasEnrollId && !hasName) return null;

    const start = new Date(pass.startDate);
    const end = new Date(pass.endDate);
    const perDay: PassAttendanceDay[] = [];

    // Iterate day by day between startDate and endDate (UTC dates)
    for (
      const d = new Date(start);
      d <= end;
      d.setUTCDate(d.getUTCDate() + 1)
    ) {
      const dayStart = new Date(d);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(d);
      dayEnd.setUTCHours(23, 59, 59, 999);

      const qb = this.attendanceRepo
        .createQueryBuilder("a")
        .where("a.shelterId = :shelterId", { shelterId })
        .andWhere("a.arriveTime >= :wStart AND a.arriveTime <= :wEnd", {
          wStart: dayStart.getTime(),
          wEnd: dayEnd.getTime(),
        })
        .take(1);

      if (hasEnrollId)
        qb.andWhere("a.enrollId = :enrollId", {
          enrollId: Number(pass.enrollId),
        });
      else if (hasName)
        qb.andWhere("LOWER(a.staffName) = LOWER(:name)", {
          name: clientFullName,
        });

      const found = await qb.getOne();
      const dateStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
      perDay.push({ date: dateStr, status: found ? "onTime" : "late" });
    }

    const onTimeCount = perDay.filter((x) => x.status === "onTime").length;
    const lateCount = perDay.filter((x) => x.status === "late").length;
    const attendanceStatus: "onTime" | "late" | "partial" =
      lateCount === 0 ? "onTime" : onTimeCount === 0 ? "late" : "partial";
    return { perDay, onTimeCount, lateCount, attendanceStatus };
  }

  async create(createClientPassDto: CreateClientPassDto, shelterId: string) {
    if (!shelterId)
      throw new BadRequestException(
        "Shelter ID not found in token or invalid.",
      );
    const hasEnrollId =
      createClientPassDto.enrollId != null &&
      !isNaN(Number(createClientPassDto.enrollId));
    const hasClientId = !!createClientPassDto.clientId?.trim();
    if (!hasEnrollId && !hasClientId)
      throw new BadRequestException("Either clientId or enrollId is required.");

    const shelterTimezone = await this.getShelterTimezone(shelterId);
    const startUtc = wallClockToUtc(
      createClientPassDto.startDate,
      createClientPassDto.startTime,
      shelterTimezone,
    );
    const endUtc = wallClockToUtc(
      createClientPassDto.endDate,
      createClientPassDto.endTime,
      shelterTimezone,
    );

    if (hasEnrollId) {
      const pass = this.passRepo.create({
        enrollId: Number(createClientPassDto.enrollId),
        shelterId,
        startDate: startUtc,
        endDate: endUtc,
      });
      const saved = await this.passRepo.save(pass);
      const result = addIsExpired(saved);
      const attendanceStatus = await this.getAttendanceStatusForPass(
        saved,
        null,
        shelterId,
      );
      if (attendanceStatus) result.attendanceStatus = attendanceStatus;
      return result;
    }

    const clientIdStr = createClientPassDto.clientId!.trim();
    let client = await this.clientRepo.findOne({
      where: { id: clientIdStr, shelterId },
    });
    if (!client)
      client = await this.clientRepo.findOne({
        where: { caresId: clientIdStr, shelterId },
      });
    const clientExists = !!client;
    if (client && !client.isActive)
      throw new BadRequestException(
        "Client is inactive. Only active clients can have passes.",
      );

    const pass = this.passRepo.create({
      clientId: client?.id || clientIdStr,
      shelterId,
      startDate: startUtc,
      endDate: endUtc,
    });
    const saved = await this.passRepo.save(pass);

    const result = addIsExpired(saved);
    if (!clientExists) {
      result.clientNotFoundInDb = true;
      result.message =
        "Pass created. ClientId was not found in clients collection.";
    }
    if (client) {
      const attendanceStatus = await this.getAttendanceStatusForPass(
        saved,
        client.fullName,
        shelterId,
      );
      if (attendanceStatus) result.attendanceStatus = attendanceStatus;
    }
    return result;
  }

  async findAllByShelter(shelterId: string) {
    if (!shelterId)
      throw new BadRequestException(
        "Shelter ID not found in token or invalid.",
      );
    const passes = await this.passRepo.find({
      where: { shelterId },
      order: { createdAt: "DESC" },
    });
    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const client = p.clientId
        ? await this.clientRepo.findOne({ where: { id: p.clientId } })
        : null;
      const attendanceStatus = await this.getAttendanceStatusForPass(
        p,
        client?.fullName,
        shelterId,
      );
      if (attendanceStatus) p.attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  async findByEnrollId(enrollId: number, shelterId: string) {
    if (!shelterId)
      throw new BadRequestException(
        "Shelter ID not found in token or invalid.",
      );
    const enrollIdNum = Number(enrollId);
    if (isNaN(enrollIdNum)) throw new BadRequestException("Invalid enrollId");
    const passes = await this.passRepo.find({
      where: { enrollId: enrollIdNum, shelterId },
      order: { createdAt: "DESC" },
    });
    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const attendanceStatus = await this.getAttendanceStatusForPass(
        p,
        null,
        shelterId,
      );
      if (attendanceStatus) p.attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }

  async findByClientIdOrEnrollId(idOrEnrollId: string, shelterId: string) {
    const str = idOrEnrollId?.trim();
    if (!str)
      throw new BadRequestException("Client ID or enrollId is required");
    if (!shelterId)
      throw new BadRequestException(
        "Shelter ID not found in token or invalid.",
      );

    const isEnrollId = /^\d+$/.test(str);
    let passes: ClientPass[];

    if (isEnrollId) {
      passes = await this.passRepo.find({
        where: { enrollId: Number(str), shelterId },
        order: { createdAt: "DESC" },
      });
    } else {
      passes = await this.passRepo.find({
        where: { clientId: str, shelterId },
        order: { createdAt: "DESC" },
      });
    }

    const withExpired = passes.map(addIsExpired);
    for (const p of withExpired) {
      const client = p.clientId
        ? await this.clientRepo.findOne({ where: { id: p.clientId } })
        : null;
      const attendanceStatus = await this.getAttendanceStatusForPass(
        p,
        client?.fullName,
        shelterId,
      );
      if (attendanceStatus) p.attendanceStatus = attendanceStatus;
    }
    return withExpired;
  }
}
