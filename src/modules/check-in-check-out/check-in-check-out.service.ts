import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { CheckInCheckOut } from "./entities/check-in-check-out.entity";
import { Attendance } from "../attendance/entities/attendance.entity";
import { CheckInDto } from "./dto/check-in.dto";
import { CheckOutDto } from "./dto/check-out.dto";
import { Room } from "../rooms/entities/room.entity";
import { StaffUser } from "../users/entities/user.entity";
import { Employee } from "../employees/entities/employee.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import { ClientPass } from "../passes/entities/client-pass.entity";
import { resolveCompanyIdForInsert } from "../../common/utils/company-scope.utils";

@Injectable()
export class CheckInCheckOutService {
  private readonly logger = new Logger(CheckInCheckOutService.name);

  constructor(
    @InjectRepository(CheckInCheckOut)
    private checkInCheckOutRepo: Repository<CheckInCheckOut>,
    @InjectRepository(Attendance)
    private attendanceRepo: Repository<Attendance>,
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(StaffUser) private userRepo: Repository<StaffUser>,
    @InjectRepository(Employee) private employeeRepo: Repository<Employee>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    @InjectRepository(ClientPass)
    private clientPassRepo: Repository<ClientPass>,
  ) {}

  private convertBedNumberToLetter(bedNumber: string): string {
    const match = bedNumber.match(/^(.+)-(\d+)$/);
    if (match) {
      const n = parseInt(match[2], 10);
      if (n >= 1 && n <= 26)
        return `${match[1]}-${String.fromCharCode(64 + n)}`;
    }
    return bedNumber;
  }

  private convertBedNumberToNumeric(bedNumber: string): string {
    const match = bedNumber.match(/^(.+)-([A-Z])$/);
    if (match) {
      const n = match[2].charCodeAt(0) - 64;
      if (n >= 1 && n <= 26) return `${match[1]}-${n}`;
    }
    return bedNumber;
  }

  private formatDateTime(d: Date, tzOffsetMinutes?: number): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    // Shift UTC instant by the caller's timezone offset to get local wall-clock time
    const offsetMs = (tzOffsetMinutes ?? 0) * 60 * 1000;
    const local = new Date(d.getTime() + offsetMs);
    return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
  }

  private async getCreatorInfo(user: any) {
    if (!user)
      return {
        createdByType: "unknown",
        createdById: "",
        createdByName: "Unknown",
      };
    if (user.role === "staff" && user.employeeId) {
      try {
        const employee = await this.employeeRepo.findOne({
          where: { id: user.employeeId },
        });
        if (employee)
          return {
            createdByType: "employee",
            createdById: user.employeeId,
            createdByName: employee.fullName || user.email || "Employee",
          };
      } catch {}
      return {
        createdByType: "employee",
        createdById: user.employeeId,
        createdByName: user.email || "Employee",
      };
    }
    if (user.role === "shelter" && user.shelterId) {
      try {
        const shelter = await this.shelterRepo.findOne({
          where: { id: user.shelterId },
        });
        if (shelter)
          return {
            createdByType: "shelter",
            createdById: user.shelterId,
            createdByName: shelter.name || user.email || "Shelter",
          };
      } catch {}
      return {
        createdByType: "shelter",
        createdById: user.shelterId,
        createdByName: user.email || "Shelter",
      };
    }
    return {
      createdByType: user.role || "unknown",
      createdById: user.employeeId || user.shelterId || "",
      createdByName: user.email || "Unknown",
    };
  }

  private async getPassCoverageForArrival(
    enrollId: number,
    shelterId: string,
    arrivalDate: Date,
  ): Promise<"onTime" | null> {
    const dayStart = new Date(
      arrivalDate.getFullYear(),
      arrivalDate.getMonth(),
      arrivalDate.getDate(),
      0,
      0,
      0,
    );
    const dayEnd = new Date(
      arrivalDate.getFullYear(),
      arrivalDate.getMonth(),
      arrivalDate.getDate(),
      23,
      59,
      59,
    );
    const passes = await this.clientPassRepo
      .createQueryBuilder("p")
      .where("p.enrollId = :enrollId", { enrollId })
      .andWhere("p.shelterId = :shelterId", { shelterId })
      .andWhere("p.startDate <= :dayEnd AND p.endDate >= :dayStart", {
        dayEnd,
        dayStart,
      })
      .getMany();
    if (!passes.length) return null;
    const attMinutes = arrivalDate.getHours() * 60 + arrivalDate.getMinutes();
    for (const pass of passes) {
      const [sh, sm] = (pass.startTime || "00:00").split(":").map(Number);
      const [eh, em] = (pass.endTime || "23:59").split(":").map(Number);
      if (attMinutes >= sh * 60 + sm && attMinutes <= eh * 60 + em)
        return "onTime";
    }
    return null;
  }

  private async resolveShelterId(
    dtoShelterId: string | undefined,
    requestUser?: any,
  ): Promise<string | undefined> {
    const shelterId = dtoShelterId || requestUser?.shelterId;
    if (!shelterId) return undefined;

    if (requestUser?.role === "company" && requestUser?.userId) {
      const shelter = await this.shelterRepo.findOne({
        where: {
          id: shelterId,
          companyId: requestUser.userId,
          isDeleted: false,
        },
      });
      if (!shelter) {
        throw new BadRequestException("Invalid shelter ID for this company.");
      }
    }

    return shelterId;
  }

  async getBedsByRoomNumber(roomNumber: string, shelterId?: string) {
    const room = shelterId
      ? await this.roomRepo.findOne({ where: { roomNumber, shelterId } })
      : await this.roomRepo.findOne({ where: { roomNumber } });
    if (!room)
      throw new NotFoundException(
        `Room ${roomNumber} not found${shelterId ? " for this shelter" : ""}`,
      );
    const allBeds = room.beds.map((bed: any) => ({
      bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
      status: bed.assignedUserId ? "occupied" : bed.status || "vacant",
      assignedUserId: bed.assignedUserId || null,
      assignedClientName: bed.assignedClientName || null,
    }));
    return {
      roomId: room.id,
      roomNumber: room.roomNumber,
      floor: room.floor,
      totalBeds: allBeds.length,
      occupiedBeds: allBeds.filter((b: any) => b.status === "occupied").length,
      vacantBeds: allBeds.filter((b: any) => b.status === "vacant").length,
      outOfOrderBeds: allBeds.filter((b: any) => b.status === "out of order")
        .length,
      beds: allBeds,
    };
  }

  async getUserDetailsByBed(
    roomNumber: string,
    bedNumber: string,
    shelterId?: string,
  ) {
    const room = shelterId
      ? await this.roomRepo.findOne({ where: { roomNumber, shelterId } })
      : await this.roomRepo.findOne({ where: { roomNumber } });
    if (!room) throw new NotFoundException(`Room ${roomNumber} not found`);
    const numericBedNumber = this.convertBedNumberToNumeric(bedNumber);
    const bed = room.beds.find(
      (b: any) => b.bedNumber === numericBedNumber || b.bedNumber === bedNumber,
    );
    if (!bed)
      throw new NotFoundException(
        `Bed ${bedNumber} not found in room ${roomNumber}`,
      );
    if (!bed.assignedUserId)
      return {
        bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
        status: bed.status || "vacant",
        assignedUser: null,
        message: "This bed is not assigned to any user",
      };
    const user = shelterId
      ? await this.userRepo.findOne({
          where: { enrollId: String(bed.assignedUserId), shelterId },
        })
      : await this.userRepo.findOne({
          where: { enrollId: String(bed.assignedUserId) },
        });
    if (!user)
      throw new NotFoundException(
        `User with enrollId ${bed.assignedUserId} not found`,
      );
    return {
      bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
      status: "occupied",
      assignedUser: {
        enrollId: user.enrollId,
        staffNumber: user.staffNumber,
        name: user.name,
        departmentId: user.departmentId,
        email: user.email,
        phone: user.phone,
      },
    };
  }

  async checkIn(checkInDto: CheckInDto, requestUser?: any) {
    const shelterId = await this.resolveShelterId(
      checkInDto.shelterId,
      requestUser,
    );
    const room = shelterId
      ? await this.roomRepo.findOne({
          where: { roomNumber: checkInDto.roomNumber, shelterId },
        })
      : await this.roomRepo.findOne({
          where: { roomNumber: checkInDto.roomNumber },
        });
    if (!room)
      throw new NotFoundException(
        `Room ${checkInDto.roomNumber} not found${shelterId ? " for this shelter" : ""}`,
      );
    const numericBedNumber = this.convertBedNumberToNumeric(
      checkInDto.bedNumber,
    );
    const bed = room.beds.find(
      (b: any) =>
        b.bedNumber === numericBedNumber ||
        b.bedNumber === checkInDto.bedNumber,
    );
    if (!bed)
      throw new NotFoundException(`Bed ${checkInDto.bedNumber} not found`);
    if (bed.status === "out of order")
      throw new BadRequestException({
        message: `Cannot check in to bed ${checkInDto.bedNumber} because it is out of order.`,
      });
    const user = await this.userRepo.findOne({
      where: { enrollId: String(checkInDto.enrollId) },
    });
    if (!user)
      throw new NotFoundException(
        `User with enrollId ${checkInDto.enrollId} not found`,
      );
    if (bed.assignedUserId && bed.assignedUserId !== checkInDto.enrollId)
      throw new BadRequestException({
        message: `Bed ${checkInDto.bedNumber} is already occupied by another user.`,
      });
    if (!room.shelterId)
      throw new BadRequestException({
        message: `Room ${checkInDto.roomNumber} is not associated with a shelter.`,
      });
    if (!user.name)
      throw new BadRequestException({
        message: `User ${checkInDto.enrollId} has no name.`,
      });
    if (!bed.assignedUserId) {
      bed.assignedUserId = checkInDto.enrollId;
      await this.roomRepo.save(room);
    }

    const attendanceTime = checkInDto.attendanceTime
      ? new Date(checkInDto.attendanceTime)
      : new Date();
    const creatorInfo = await this.getCreatorInfo(requestUser);
    const passCoverage = room.shelterId
      ? await this.getPassCoverageForArrival(
          checkInDto.enrollId,
          room.shelterId,
          attendanceTime,
        )
      : null;
    const uniqueId = Date.now();
    const companyId = await resolveCompanyIdForInsert(
      this.shelterRepo,
      requestUser
        ? { role: requestUser.role, userId: requestUser.userId }
        : undefined,
      room.shelterId,
    );

    const attendanceRecord = this.attendanceRepo.create({
      attendanceId: uniqueId,
      staffId: checkInDto.enrollId,
      staffNumber: user.staffNumber || String(checkInDto.enrollId),
      enrollId: checkInDto.enrollId,
      staffName: user.name,
      type: 0,
      arriveTime: attendanceTime.getTime(),
      arriveTimeStr: this.formatDateTime(
        attendanceTime,
        checkInDto.tzOffsetMinutes,
      ),
      inout: 0,
      mode: undefined,
      event: 0,
      source: "manual",
      roomNumber: checkInDto.roomNumber,
      bedNumber: bed.bedNumber,
      deptId: user.departmentId,
      customerId: user.customerId,
      shelterId: room.shelterId,
      companyId,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
      remark: passCoverage === null ? "curfew" : undefined,
    });
    await this.attendanceRepo.save(attendanceRecord);

    return {
      message: "Arrival recorded successfully",
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: 0,
      },
      bed: {
        bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
        status: "occupied",
        assignedUser: {
          enrollId: user.enrollId,
          staffNumber: user.staffNumber,
          name: user.name,
          departmentId: user.departmentId,
          email: user.email,
          phone: user.phone,
        },
      },
    };
  }

  async checkOut(checkOutDto: CheckOutDto, requestUser?: any) {
    const shelterId = await this.resolveShelterId(
      checkOutDto.shelterId,
      requestUser,
    );
    if (!shelterId) throw new BadRequestException("Shelter ID is required.");
    const room = await this.roomRepo.findOne({
      where: { roomNumber: checkOutDto.roomNumber, shelterId },
    });
    if (!room)
      throw new NotFoundException(
        `Room ${checkOutDto.roomNumber} not found for this shelter`,
      );
    const numericBedNumber = this.convertBedNumberToNumeric(
      checkOutDto.bedNumber,
    );
    const bed = room.beds.find(
      (b: any) =>
        b.bedNumber === numericBedNumber ||
        b.bedNumber === checkOutDto.bedNumber,
    );
    if (!bed)
      throw new NotFoundException(`Bed ${checkOutDto.bedNumber} not found`);
    if (!bed.assignedUserId)
      throw new BadRequestException({
        message: `Bed ${checkOutDto.bedNumber} is not occupied.`,
      });
    if (bed.assignedUserId !== checkOutDto.enrollId)
      throw new BadRequestException({
        message: `Bed ${checkOutDto.bedNumber} is occupied by a different user.`,
      });
    const user = await this.userRepo.findOne({
      where: { enrollId: String(checkOutDto.enrollId) },
    });
    if (!user)
      throw new NotFoundException(
        `User with enrollId ${checkOutDto.enrollId} not found`,
      );
    if (!room.shelterId)
      throw new BadRequestException({
        message: `Room ${checkOutDto.roomNumber} is not associated with a shelter.`,
      });
    if (!user.name)
      throw new BadRequestException({
        message: `User ${checkOutDto.enrollId} has no name.`,
      });

    const attendanceTime = checkOutDto.attendanceTime
      ? new Date(checkOutDto.attendanceTime)
      : new Date();
    const creatorInfo = await this.getCreatorInfo(requestUser);
    const uniqueId = Date.now();
    const companyId = await resolveCompanyIdForInsert(
      this.shelterRepo,
      requestUser
        ? { role: requestUser.role, userId: requestUser.userId }
        : undefined,
      room.shelterId,
    );

    const attendanceRecord = this.attendanceRepo.create({
      attendanceId: uniqueId,
      staffId: checkOutDto.enrollId,
      staffNumber: user.staffNumber || String(checkOutDto.enrollId),
      enrollId: checkOutDto.enrollId,
      staffName: user.name,
      type: 0,
      arriveTime: attendanceTime.getTime(),
      arriveTimeStr: this.formatDateTime(
        attendanceTime,
        checkOutDto.tzOffsetMinutes,
      ),
      inout: 1,
      mode: undefined,
      event: 0,
      source: "manual",
      roomNumber: checkOutDto.roomNumber,
      bedNumber: bed.bedNumber,
      deptId: user.departmentId,
      customerId: user.customerId,
      shelterId: room.shelterId,
      companyId,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
    });
    await this.attendanceRepo.save(attendanceRecord);

    return {
      message: "Departure recorded successfully",
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: 1,
      },
      bed: {
        bedNumber: this.convertBedNumberToLetter(bed.bedNumber),
        status: bed.status,
        assignedUser: null,
      },
    };
  }

  async getAllCheckInCheckOutHistory() {
    const records = await this.checkInCheckOutRepo.find({
      order: { attendanceTime: "DESC" },
    });
    return {
      totalRecords: records.length,
      records: records.map((r) => ({
        id: r.id,
        roomNumber: r.roomNumber,
        bedNumber: r.bedNumber,
        enrollId: r.enrollId,
        staffNumber: r.staffNumber,
        userName: r.userName,
        departmentId: r.departmentId,
        email: r.email,
        phone: r.phone,
        action: r.action,
        attendanceTime: r.attendanceTime,
        createdAt: (r as any).createdAt,
      })),
    };
  }
}
