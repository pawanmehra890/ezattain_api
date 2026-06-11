import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository, IsNull, In } from "typeorm";
import * as XLSX from "xlsx";
import { Room } from "./entities/room.entity";
import { CreateRoomDto } from "./dto/create-room.dto";
import { CreateRoomWithBedDto } from "./dto/create-room-with-bed.dto";
import { AddBedToRoomDto } from "./dto/add-bed-to-room.dto";
import { UpdateBedStatusDto } from "./dto/update-bed-status.dto";
import { RoomsUploadExcelDto } from "./dto/upload-excel.dto";
import { AssignUserToBedDto } from "./dto/assign-user-to-bed.dto";
import { StaffUser } from "../users/entities/user.entity";
import { BedAssignmentHistory } from "./entities/bed-assignment-history.entity";
import { Shelter } from "../shelters/entities/shelter.entity";
import {
  CompanyListScope,
  JwtUserLike,
  applyCompanyScopeToQueryBuilder,
  resolveCompanyIdForInsert,
  withCompanyId,
} from "../../common/utils/company-scope.utils";
import { PlanLimitsService } from "../member-plans/plan-limits.service";

@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);
  private readonly MAX_BEDS_PER_ROOM = 10;

  constructor(
    @InjectRepository(Room) private roomRepo: Repository<Room>,
    @InjectRepository(StaffUser) private userRepo: Repository<StaffUser>,
    @InjectRepository(BedAssignmentHistory)
    private historyRepo: Repository<BedAssignmentHistory>,
    @InjectRepository(Shelter) private shelterRepo: Repository<Shelter>,
    private readonly planLimitsService: PlanLimitsService,
  ) {}

  private countBeds(beds: any[]): number {
    return (beds || []).length;
  }

  private assertCanAddBedsToRoom(
    roomNumber: string,
    beds: any[],
    bedsToAdd: number,
  ): void {
    const currentCount = this.countBeds(beds);
    if (currentCount + bedsToAdd > this.MAX_BEDS_PER_ROOM) {
      throw new BadRequestException(
        `A room cannot have more than ${this.MAX_BEDS_PER_ROOM} beds. Room ${roomNumber} currently has ${currentCount} bed(s).`,
      );
    }
  }

  private getFieldValue(row: any, possibleKeys: string[]): string | undefined {
    for (const key of possibleKeys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== "")
        return String(row[key]).trim();
    }
    const rowKeys = Object.keys(row);
    for (const key of possibleKeys) {
      const lowerKey = key.toLowerCase();
      for (const rowKey of rowKeys) {
        if (
          rowKey.toLowerCase() === lowerKey &&
          row[rowKey] !== undefined &&
          row[rowKey] !== null &&
          row[rowKey] !== ""
        )
          return String(row[rowKey]).trim();
      }
    }
    return undefined;
  }

  async uploadExcel(uploadExcelDto: RoomsUploadExcelDto, shelterId: string) {
    if (!shelterId)
      throw new BadRequestException("Shelter ID is required for bulk upload");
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

      const results = { created: 0, updated: 0, errors: [] as string[] };
      const roomMap = new Map<
        string,
        { roomNumber: string; floor: number; beds: any[] }
      >();

      for (let i = 0; i < data.length; i++) {
        const row = data[i] as any;
        const rowNumber = i + 2;
        try {
          const roomNumber = this.getFieldValue(row, [
            "Room Number",
            "roomNumber",
            "RoomNumber",
          ]);
          const floorStr = this.getFieldValue(row, ["Floor", "floor"]);
          const bedNumber = this.getFieldValue(row, [
            "Bed Number",
            "bedNumber",
            "BedNumber",
          ]);
          const statusStr = this.getFieldValue(row, [
            "Status",
            "status",
            "Bed Status",
            "bedStatus",
          ]);

          if (!roomNumber || !floorStr) {
            results.errors.push(`Row ${rowNumber}: Missing required fields`);
            continue;
          }
          const floor = parseInt(floorStr, 10);
          if (isNaN(floor)) {
            results.errors.push(`Row ${rowNumber}: Invalid floor number`);
            continue;
          }

          const roomKey = `${roomNumber}_${floor}`;
          if (!roomMap.has(roomKey))
            roomMap.set(roomKey, { roomNumber, floor, beds: [] });
          const roomData = roomMap.get(roomKey)!;

          if (bedNumber && bedNumber.trim() !== "") {
            let status = "vacant";
            if (statusStr) {
              const sl = String(statusStr).toLowerCase().trim();
              if (
                sl === "out of order" ||
                sl === "outoforder" ||
                sl === "false" ||
                sl === "0"
              )
                status = "out of order";
            }
            const existingBed = roomData.beds.find(
              (b) => b.bedNumber === bedNumber,
            );
            if (!existingBed)
              roomData.beds.push({ bedNumber: bedNumber.trim(), status });
            else existingBed.status = status;
          }
        } catch (error) {
          results.errors.push(`Row ${rowNumber}: ${error.message}`);
        }
      }

      const shelter = await this.shelterRepo.findOne({
        where: { id: shelterId },
      });
      const companyId = shelter?.companyId;
      if (companyId) {
        let newRoomCount = 0;
        for (const [, roomData] of roomMap.entries()) {
          const existing = await this.roomRepo.findOne({
            where: {
              roomNumber: roomData.roomNumber,
              floor: roomData.floor,
              shelterId,
              deletedAt: IsNull(),
            },
          });
          if (!existing) newRoomCount++;
        }
        if (newRoomCount > 0) {
          await this.planLimitsService.assertCanAdd(
            companyId,
            "rooms",
            newRoomCount,
          );
        }
      }

      for (const [, roomData] of roomMap.entries()) {
        try {
          const existing = await this.roomRepo.findOne({
            where: {
              roomNumber: roomData.roomNumber,
              floor: roomData.floor,
              shelterId,
              deletedAt: IsNull(),
            },
          });
          if (existing) {
            let bedsToAdd = 0;
            for (const newBed of roomData.beds) {
              const existingBed = (existing.beds || []).find(
                (b: any) => b.bedNumber === newBed.bedNumber,
              );
              if (!existingBed) bedsToAdd++;
            }
            this.assertCanAddBedsToRoom(
              roomData.roomNumber,
              existing.beds,
              bedsToAdd,
            );
            for (const newBed of roomData.beds) {
              const idx = (existing.beds || []).findIndex(
                (b: any) => b.bedNumber === newBed.bedNumber,
              );
              if (idx !== -1) existing.beds[idx].status = newBed.status;
              else existing.beds = [...(existing.beds || []), newBed];
            }
            await this.roomRepo.save(existing);
            results.updated++;
          } else {
            if (roomData.beds.length > this.MAX_BEDS_PER_ROOM) {
              results.errors.push(
                `Room ${roomData.roomNumber}: cannot have more than ${this.MAX_BEDS_PER_ROOM} beds`,
              );
              continue;
            }
            await this.roomRepo.save(
              this.roomRepo.create({
                roomNumber: roomData.roomNumber,
                floor: roomData.floor,
                beds: roomData.beds,
                shelterId,
              }),
            );
            results.created++;
          }
        } catch (error) {
          results.errors.push(
            `Error processing room ${roomData.roomNumber}: ${error.message}`,
          );
        }
      }
      return { message: "Excel file processed successfully", results };
    } catch (error) {
      throw new BadRequestException(
        `Failed to process Excel file: ${error.message}`,
      );
    }
  }

  private formatBeds(beds: any[]) {
    return (beds || []).map((bed) => {
      const bedStatus =
        bed.status || (bed.assignedUserId ? "occupied" : "vacant");
      return {
        bedNumber: bed.bedNumber,
        status: bedStatus,
        assignedUserId: bed.assignedUserId || null,
        assignedClientName: bed.assignedClientName || null,
        caresId: null,
      };
    });
  }

  private async enrichRoomsBedsWithAssignedUsers(rooms: any[]) {
    if (!rooms?.length) return rooms;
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
      const users = await this.userRepo.find({
        where: { enrollId: In(enrollIds) },
      });
      users.forEach((user) => userMap.set(String(user.enrollId), user));
    }
    return rooms.map((room) => ({
      ...room,
      beds: this.formatBeds(room.beds || []).map((bed) => {
        if (!bed.assignedUserId) return bed;
        const user = userMap.get(String(bed.assignedUserId));
        if (!user) return bed;
        return {
          ...bed,
          caresId: user.icCard || null,
          assignedUser: {
            enrollId: user.enrollId,
            staffNumber: user.staffNumber,
            name: user.name,
            departmentId: user.departmentId,
            email: user.email,
            phone: user.phone,
            caresId: user.icCard || null,
          },
        };
      }),
    }));
  }

  async findAll(
    scope: CompanyListScope = {},
    roomNumber?: string,
    status?: string,
    includeShelterName: boolean = false,
    page: number = 1,
    limit: number = 10,
    noPagination: boolean = false,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    const qb = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL");
    applyCompanyScopeToQueryBuilder(qb, "r", scope);
    if (roomNumber)
      qb.andWhere("r.roomNumber ILIKE :rn", { rn: `%${roomNumber}%` });
    const ROOM_SORT_COLS: Record<string, string> = {
      roomNumber: "r.roomNumber",
      floor: "r.floor",
      createdAt: "r.createdAt",
    };
    const roomSortCol = ROOM_SORT_COLS[sortBy || ""] || "r.roomNumber";
    qb.orderBy(roomSortCol, sortOrder);
    const rooms = await qb.getMany();

    let formattedRooms = await this.enrichRoomsBedsWithAssignedUsers(rooms);

    if (status) {
      const sl = status.toLowerCase();
      formattedRooms = formattedRooms
        .map((r) => ({
          ...r,
          beds: r.beds.filter(
            (b: any) =>
              b.status === (sl === "outoforder" ? "out of order" : sl),
          ),
        }))
        .filter((r) => r.beds.length > 0);
    }
    if (includeShelterName)
      formattedRooms = await this.enrichWithShelterName(formattedRooms);

    const total = formattedRooms.length;
    if (noPagination)
      return {
        data: formattedRooms,
        pagination: { page: 1, limit: total, total, totalPages: 1 },
      };
    const skip = (page - 1) * limit;
    return {
      data: formattedRooms.slice(skip, skip + limit),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByShelter(
    shelterId: string,
    roomNumber?: string,
    status?: string,
    page: number = 1,
    limit: number = 10,
    noPagination: boolean = false,
    sortBy?: string,
    sortOrder: "ASC" | "DESC" = "DESC",
  ) {
    if (!shelterId) return [];
    const qb = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL")
      .andWhere("r.shelterId = :shelterId", { shelterId });
    if (roomNumber)
      qb.andWhere("r.roomNumber ILIKE :rn", { rn: `%${roomNumber}%` });
    const ROOM_SORT_COLS: Record<string, string> = {
      roomNumber: "r.roomNumber",
      floor: "r.floor",
      createdAt: "r.createdAt",
    };
    qb.orderBy(ROOM_SORT_COLS[sortBy || ""] || "r.roomNumber", sortOrder);
    const rooms = await qb.getMany();

    let formattedRooms = await this.enrichRoomsBedsWithAssignedUsers(rooms);
    if (status) {
      const sl = status.toLowerCase();
      formattedRooms = formattedRooms
        .map((r) => ({
          ...r,
          beds: r.beds.filter(
            (b: any) =>
              b.status === (sl === "outoforder" ? "out of order" : sl),
          ),
        }))
        .filter((r) => r.beds.length > 0);
    }

    const total = formattedRooms.length;
    if (noPagination)
      return {
        data: formattedRooms,
        pagination: { page: 1, limit: total, total, totalPages: 1 },
      };
    const skip = (page - 1) * limit;
    return {
      data: formattedRooms.slice(skip, skip + limit),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findByRoomNumber(roomNumber: string, shelterId?: string) {
    const where: any = { roomNumber, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    return this.roomRepo.findOne({ where });
  }

  async create(
    createRoomDto: CreateRoomDto,
    shelterId: string,
    user?: JwtUserLike,
  ) {
    if (!shelterId) throw new BadRequestException("Shelter ID is required");
    const companyId = await resolveCompanyIdForInsert(
      this.shelterRepo,
      user,
      shelterId,
    );
    const existing = await this.roomRepo.findOne({
      where: { roomNumber: createRoomDto.roomNumber, shelterId },
    });
    if (existing) {
      Object.assign(
        existing,
        withCompanyId({ ...createRoomDto, shelterId }, companyId),
      );
      return this.roomRepo.save(existing);
    }
    if (companyId) {
      await this.planLimitsService.assertCanAdd(companyId, "rooms");
    }
    return this.roomRepo.save(
      this.roomRepo.create(
        withCompanyId({ ...createRoomDto, shelterId }, companyId),
      ),
    );
  }

  async updateRoomStatus(
    roomId: string,
    status: "out of order" | "vacant",
    shelterId?: string,
  ) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    if (status === "out of order") {
      // Cannot mark room out of order if any bed is currently occupied
      const occupiedBeds = (room.beds || []).filter(
        (b: any) => b.assignedUserId || b.status === "occupied",
      );
      if (occupiedBeds.length > 0) {
        throw new BadRequestException(
          `Cannot mark room ${room.roomNumber} as out of order. The following beds are currently occupied: ${occupiedBeds.map((b: any) => b.bedNumber).join(", ")}. Please unassign all clients first.`,
        );
      }
      room.beds = (room.beds || []).map((b: any) => ({
        ...b,
        status: "out of order",
      }));
    } else {
      // Restore all out-of-order beds to vacant (leave occupied beds untouched)
      room.beds = (room.beds || []).map((b: any) => ({
        ...b,
        status: b.status === "out of order" ? "vacant" : b.status,
      }));
    }

    await this.roomRepo.save(room);
    return {
      message: `Room ${room.roomNumber} marked as ${status} successfully`,
      room,
    };
  }

  async update(
    id: string,
    updateData: Partial<CreateRoomDto>,
    shelterId?: string,
  ) {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${id} not found`);
    Object.assign(room, updateData);
    return this.roomRepo.save(room);
  }

  async remove(id: string, shelterId?: string) {
    const where: any = { id };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${id} not found`);
    await this.roomRepo.remove(room);
    return {
      status: "success",
      message: `Room ${room.roomNumber} deleted successfully`,
    };
  }

  async deleteBed(roomId: string, bedNumber: string, shelterId?: string) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const bed = (room.beds || []).find((b: any) => b.bedNumber === bedNumber);
    if (!bed) throw new NotFoundException(`Bed ${bedNumber} not found`);
    if (bed.status === "deleted")
      throw new BadRequestException({
        message: `Bed ${bedNumber} is already deleted.`,
      });
    if (bed.assignedUserId)
      throw new BadRequestException({
        message: `Cannot delete bed ${bedNumber} because it is currently occupied. Please unassign the user first.`,
      });
    if (bed.status !== "out of order" && bed.status !== "vacant")
      throw new BadRequestException({
        message: `Cannot delete bed ${bedNumber}. Bed must be vacant or out of order.`,
      });

    // Soft delete: keep the bed in the room but flag it as deleted so it stays visible in the list.
    room.beds = (room.beds || []).map((b: any) =>
      b.bedNumber === bedNumber
        ? {
            ...b,
            status: "deleted",
            assignedUserId: null,
            assignedClientName: null,
          }
        : b,
    );
    await this.roomRepo.save(room);
    return {
      status: "success",
      message: `Bed ${bedNumber} marked as deleted`,
      room,
    };
  }

  async restoreBed(roomId: string, bedNumber: string, shelterId?: string) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const bed = (room.beds || []).find((b: any) => b.bedNumber === bedNumber);
    if (!bed) throw new NotFoundException(`Bed ${bedNumber} not found`);
    if (bed.status !== "deleted")
      throw new BadRequestException({
        message: `Bed ${bedNumber} is not deleted.`,
      });

    // Restore the soft-deleted bed back to vacant.
    room.beds = (room.beds || []).map((b: any) =>
      b.bedNumber === bedNumber
        ? {
            ...b,
            status: "vacant",
            assignedUserId: null,
            assignedClientName: null,
          }
        : b,
    );
    await this.roomRepo.save(room);
    return { status: "success", message: `Bed ${bedNumber} restored`, room };
  }

  async deleteRoom(roomId: string, shelterId?: string) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const activeBeds = (room.beds || []).filter(
      (b: any) => b.status !== "out of order" && b.status !== "deleted",
    );
    if (activeBeds.length > 0) {
      throw new BadRequestException({
        message: `Cannot delete room ${room.roomNumber} because it has ${activeBeds.length} active bed(s): ${activeBeds.map((b: any) => b.bedNumber).join(", ")}.`,
      });
    }

    room.deletedAt = new Date();
    await this.roomRepo.save(room);
    return {
      status: "success",
      message: `Room ${room.roomNumber} deleted successfully`,
      deletedRoom: {
        roomNumber: room.roomNumber,
        floor: room.floor,
        totalBeds: (room.beds || []).length,
      },
    };
  }

  async createRoomWithBed(
    createRoomWithBedDto: CreateRoomWithBedDto,
    shelterId: string,
    user?: JwtUserLike,
    companyId?: string,
  ) {
    if (!shelterId) throw new BadRequestException("Shelter ID is required");
    const resolvedCompanyId =
      companyId ||
      (await resolveCompanyIdForInsert(this.shelterRepo, user, shelterId));
    const beds = (createRoomWithBedDto.beds || []).map((bed) => ({
      bedNumber: bed.bedNumber,
      status: bed.status || "vacant",
    }));
    const bedNumbers = beds.map((b) => b.bedNumber);
    if (bedNumbers.length !== new Set(bedNumbers).size)
      throw new BadRequestException("Duplicate bed numbers are not allowed");
    if (beds.length > this.MAX_BEDS_PER_ROOM) {
      throw new BadRequestException(
        `A room cannot have more than ${this.MAX_BEDS_PER_ROOM} beds.`,
      );
    }

    const existing = await this.roomRepo.findOne({
      where: { roomNumber: createRoomWithBedDto.roomNumber, shelterId },
    });
    if (existing) {
      if (!beds.length) {
        throw new BadRequestException(
          `Room ${createRoomWithBedDto.roomNumber} already exists. Use Add Bed to add beds to this room.`,
        );
      }
      const existingBedNumbers = (existing.beds || []).map(
        (b: any) => b.bedNumber,
      );
      // Only active (non-deleted) beds with the same number are real conflicts.
      const activeDuplicates = bedNumbers.filter((bn) => {
        const ex = (existing.beds || []).find((b: any) => b.bedNumber === bn);
        return ex && ex.status !== "deleted";
      });
      if (activeDuplicates.length > 0) {
        throw new BadRequestException(
          `Room ${createRoomWithBedDto.roomNumber} already has the following bed(s): ${activeDuplicates.join(", ")}. Please use different bed numbers.`,
        );
      }
      const bedsToAdd = beds.filter(
        (nb) => !existingBedNumbers.includes(nb.bedNumber),
      ).length;
      this.assertCanAddBedsToRoom(
        createRoomWithBedDto.roomNumber,
        existing.beds,
        bedsToAdd,
      );
      // Restore any soft-deleted beds that are being re-added.
      existing.beds = (existing.beds || []).map((b: any) => {
        const incoming = beds.find((nb) => nb.bedNumber === b.bedNumber);
        if (incoming && b.status === "deleted") {
          return {
            ...b,
            status: incoming.status || "vacant",
            assignedUserId: null,
            assignedClientName: null,
          };
        }
        return b;
      });
      // Append genuinely new beds.
      const newBeds = beds.filter(
        (nb) => !existingBedNumbers.includes(nb.bedNumber),
      );
      existing.beds = [...existing.beds, ...newBeds];
      existing.floor = createRoomWithBedDto.floor;
      if (resolvedCompanyId) existing.companyId = resolvedCompanyId;
      return this.roomRepo.save(existing);
    }
    if (resolvedCompanyId) {
      await this.planLimitsService.assertCanAdd(resolvedCompanyId, "rooms");
    }
    return this.roomRepo.save(
      this.roomRepo.create(
        withCompanyId(
          {
            roomNumber: createRoomWithBedDto.roomNumber,
            floor: createRoomWithBedDto.floor,
            beds,
            shelterId,
          },
          resolvedCompanyId,
        ),
      ),
    );
  }

  async addBedToRoom(
    roomId: string,
    addBedToRoomDto: AddBedToRoomDto,
    shelterId?: string,
  ) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const existingBed = (room.beds || []).find(
      (b: any) => b.bedNumber === addBedToRoomDto.bedNumber,
    );
    if (existingBed) {
      if (existingBed.status === "deleted") {
        // Restore a previously soft-deleted bed instead of erroring.
        room.beds = (room.beds || []).map((b: any) =>
          b.bedNumber === addBedToRoomDto.bedNumber
            ? {
                ...b,
                status: addBedToRoomDto.status || "vacant",
                assignedUserId: null,
                assignedClientName: null,
              }
            : b,
        );
        return this.roomRepo.save(room);
      }
      throw new BadRequestException(
        `Bed ${addBedToRoomDto.bedNumber} already exists in this room`,
      );
    }
    this.assertCanAddBedsToRoom(room.roomNumber, room.beds, 1);
    room.beds = [
      ...(room.beds || []),
      {
        bedNumber: addBedToRoomDto.bedNumber,
        status: addBedToRoomDto.status || "vacant",
      },
    ];
    return this.roomRepo.save(room);
  }

  async updateBedStatus(
    roomId: string,
    updateBedStatusDto: UpdateBedStatusDto,
    shelterId?: string,
  ) {
    const where: any = { id: roomId, deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const bed = (room.beds || []).find(
      (b: any) => b.bedNumber === updateBedStatusDto.bedNumber,
    );
    if (!bed)
      throw new NotFoundException(
        `Bed ${updateBedStatusDto.bedNumber} not found`,
      );
    if (bed.status === "deleted")
      throw new BadRequestException({
        message: `Bed ${updateBedStatusDto.bedNumber} is deleted and cannot be updated.`,
      });
    bed.status = updateBedStatusDto.status;
    return this.roomRepo.save(room);
  }

  async assignUserToBed(
    roomId: string,
    bedNumber: string,
    assignUserToBedDto: AssignUserToBedDto,
    shelterId?: string,
  ) {
    const where: any = { id: roomId };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const bed = (room.beds || []).find((b: any) => b.bedNumber === bedNumber);
    if (!bed) throw new NotFoundException(`Bed ${bedNumber} not found`);
    if (bed.status === "deleted")
      throw new BadRequestException({
        message: `Cannot assign user to bed ${bedNumber} because it is deleted.`,
      });
    if (bed.status === "out of order")
      throw new BadRequestException({
        message: `Cannot assign user to bed ${bedNumber} because it is out of order.`,
      });

    const user = await this.userRepo.findOne({
      where: { enrollId: String(assignUserToBedDto.enrollId) },
    });
    if (!user)
      throw new NotFoundException(
        `User with enrollId ${assignUserToBedDto.enrollId} not found`,
      );

    // Check if user already assigned elsewhere
    const allRooms = await this.roomRepo.find();
    for (const r of allRooms) {
      const existingBed = (r.beds || []).find(
        (b: any) => b.assignedUserId === assignUserToBedDto.enrollId,
      );
      if (existingBed)
        throw new BadRequestException({
          message: `User ${assignUserToBedDto.enrollId} is already assigned to bed ${existingBed.bedNumber} in room ${r.roomNumber}.`,
        });
    }

    if (
      bed.assignedUserId &&
      bed.assignedUserId !== assignUserToBedDto.enrollId
    ) {
      await this.historyRepo.save(
        this.historyRepo.create({
          roomId,
          roomNumber: room.roomNumber,
          bedNumber,
          enrollId: bed.assignedUserId,
          action: "unassigned",
          shelterId: room.shelterId,
        }),
      );
    }

    bed.assignedUserId = assignUserToBedDto.enrollId;
    bed.status = "occupied";
    bed.assignedClientName = assignUserToBedDto.clientName || undefined;
    await this.roomRepo.save(room);

    await this.historyRepo.save(
      this.historyRepo.create({
        roomId,
        roomNumber: room.roomNumber,
        bedNumber,
        enrollId: assignUserToBedDto.enrollId,
        clientName: assignUserToBedDto.clientName,
        action: "assigned",
        shelterId: room.shelterId,
      }),
    );
    return this.formatRoomWithUserDetails(
      await this.roomRepo.findOne({ where: { id: roomId } }),
    );
  }

  async unassignUserFromBed(
    roomId: string,
    bedNumber: string,
    shelterId?: string,
  ) {
    const where: any = { id: roomId };
    if (shelterId) where.shelterId = shelterId;
    const room = await this.roomRepo.findOne({ where });
    if (!room) throw new NotFoundException(`Room with ID ${roomId} not found`);

    const bed = (room.beds || []).find((b: any) => b.bedNumber === bedNumber);
    if (!bed) throw new NotFoundException(`Bed ${bedNumber} not found`);
    if (!bed.assignedUserId)
      throw new BadRequestException({
        message: `Bed ${bedNumber} is not assigned to any user.`,
      });

    const enrollId = bed.assignedUserId;
    bed.assignedUserId = undefined;
    bed.assignedClientName = undefined;
    bed.status = "vacant";
    await this.roomRepo.save(room);
    await this.historyRepo.save(
      this.historyRepo.create({
        roomId,
        roomNumber: room.roomNumber,
        bedNumber,
        enrollId,
        action: "unassigned",
        shelterId: room.shelterId,
      }),
    );
    return room;
  }

  async getAllBedAssignments(shelterId?: string) {
    const where: any = { deletedAt: IsNull() };
    if (shelterId) where.shelterId = shelterId;
    const rooms = await this.roomRepo.find({ where });
    const assignments: any[] = [];
    for (const room of rooms) {
      for (const bed of room.beds || []) {
        if (bed.assignedUserId) {
          const user = await this.userRepo.findOne({
            where: { enrollId: String(bed.assignedUserId) },
          });
          assignments.push({
            roomId: room.id,
            roomNumber: room.roomNumber,
            floor: room.floor,
            bedNumber: bed.bedNumber,
            status: "occupied",
            caresId: user?.icCard || null,
            assignedUser: user
              ? {
                  enrollId: user.enrollId,
                  staffNumber: user.staffNumber,
                  name: user.name,
                  departmentId: user.departmentId,
                  email: user.email,
                  phone: user.phone,
                  caresId: user.icCard || null,
                }
              : null,
          });
        }
      }
    }
    return { totalAssignments: assignments.length, assignments };
  }

  async getAllRoomsWithBedAssignments(shelterId?: string) {
    const where: any = {};
    if (shelterId) where.shelterId = shelterId;
    const rooms = await this.roomRepo.find({ where });
    const roomsWithAssignments = await Promise.all(
      rooms.map(async (room) => {
        const activeRoomBeds = (room.beds || []).filter(
          (b: any) => b.status !== "deleted",
        );
        const bedsWithUsers = await Promise.all(
          activeRoomBeds.map(async (bed: any) => {
            let assignedUser: any = null;
            let caresId: string | null = null;
            if (bed.assignedUserId) {
              const user = await this.userRepo.findOne({
                where: { enrollId: String(bed.assignedUserId) },
              });
              if (user) {
                assignedUser = {
                  enrollId: user.enrollId,
                  staffNumber: user.staffNumber,
                  name: user.name,
                };
                caresId = user.icCard || null;
              }
            }
            return {
              bedNumber: bed.bedNumber,
              status: bed.assignedUserId ? "occupied" : bed.status || "vacant",
              assignedUserId: bed.assignedUserId || null,
              assignedClientName: bed.assignedClientName || null,
              caresId,
              assignedUser,
            };
          }),
        );
        return {
          roomId: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: activeRoomBeds.length,
          assignedBeds: activeRoomBeds.filter((b: any) => b.assignedUserId)
            .length,
          beds: bedsWithUsers,
        };
      }),
    );
    return {
      totalRooms: roomsWithAssignments.length,
      rooms: roomsWithAssignments,
    };
  }

  async getCompleteRoomBedUserData(shelterId?: string) {
    const qb = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL")
      .orderBy("r.createdAt", "DESC");
    if (shelterId) qb.andWhere("r.shelterId = :shelterId", { shelterId });
    const rooms = await qb.getMany();

    const completeData = await Promise.all(
      rooms.map(async (room) => {
        const activeRoomBeds = (room.beds || []).filter(
          (b: any) => b.status !== "deleted",
        );
        const bedsWithData = await Promise.all(
          activeRoomBeds.map(async (bed: any) => {
            let assignedUser: any = null;
            let caresId: string | null = null;
            if (bed.assignedUserId) {
              const user = await this.userRepo.findOne({
                where: { enrollId: String(bed.assignedUserId) },
              });
              if (user) {
                assignedUser = {
                  enrollId: user.enrollId,
                  staffNumber: user.staffNumber,
                  name: user.name,
                  departmentId: user.departmentId,
                  email: user.email,
                  phone: user.phone,
                };
                caresId = user.icCard || null;
              }
            }
            const bedHistory = await this.historyRepo.find({
              where: {
                roomId: room.id,
                bedNumber: bed.bedNumber,
                action: "assigned",
              },
              order: { createdAt: "DESC" },
            });
            return {
              bedNumber: bed.bedNumber,
              status: bed.assignedUserId ? "occupied" : bed.status || "vacant",
              assignedUserId: bed.assignedUserId || null,
              assignedClientName: bed.assignedClientName || null,
              caresId,
              assignedUser,
              assignmentHistory: bedHistory.map((h) => ({
                enrollId: h.enrollId,
                clientName: h.clientName || null,
                assignedAt: h.createdAt,
              })),
            };
          }),
        );
        return {
          roomId: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          totalBeds: activeRoomBeds.length,
          activeBeds: activeRoomBeds.filter(
            (b: any) => b.status !== "out of order",
          ).length,
          occupiedBeds: activeRoomBeds.filter((b: any) => b.assignedUserId)
            .length,
          availableBeds: activeRoomBeds.filter(
            (b: any) => !b.assignedUserId && b.status === "vacant",
          ).length,
          beds: bedsWithData,
        };
      }),
    );

    const totalBeds = completeData.reduce((s, r) => s + r.totalBeds, 0);
    const totalActiveBeds = completeData.reduce((s, r) => s + r.activeBeds, 0);
    return {
      summary: {
        totalRooms: completeData.length,
        totalBeds,
        totalActiveBeds,
        totalOccupiedBeds: completeData.reduce((s, r) => s + r.occupiedBeds, 0),
        totalAvailableBeds: completeData.reduce(
          (s, r) => s + r.availableBeds,
          0,
        ),
      },
      rooms: completeData,
    };
  }

  async getAllBedrooms(shelterId?: string) {
    const qb = this.roomRepo
      .createQueryBuilder("r")
      .where("r.deletedAt IS NULL");
    if (shelterId) qb.andWhere("r.shelterId = :shelterId", { shelterId });
    const rooms = await qb.getMany();
    const allBedrooms: any[] = [];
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
      const users = await this.userRepo.find({
        where: { enrollId: In(enrollIds) },
      });
      users.forEach((user) => userMap.set(String(user.enrollId), user));
    }
    for (const room of rooms) {
      for (const bed of (room.beds || []).filter(
        (b: any) => b.status !== "deleted",
      )) {
        let caresId: string | null = null;
        if (bed.assignedUserId) {
          const user = userMap.get(String(bed.assignedUserId));
          if (user) caresId = user.icCard || null;
        }
        allBedrooms.push({
          bedId: `${room.id}_${bed.bedNumber}`,
          roomId: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          bedNumber: bed.bedNumber,
          status: bed.assignedUserId ? "occupied" : bed.status || "vacant",
          assignedUserId: bed.assignedUserId || null,
          caresId,
        });
      }
    }
    allBedrooms.sort(
      (a, b) =>
        a.roomNumber.localeCompare(b.roomNumber) ||
        a.floor - b.floor ||
        a.bedNumber.localeCompare(b.bedNumber),
    );
    return {
      total: allBedrooms.length,
      occupied: allBedrooms.filter((b) => b.status === "occupied").length,
      vacant: allBedrooms.filter((b) => b.status === "vacant").length,
      outOfOrder: allBedrooms.filter((b) => b.status === "out of order").length,
      bedrooms: allBedrooms,
    };
  }

  async getUnassignedClients(shelterId?: string, companyId?: string) {
    const userWhere: any = { isActive: true };
    if (companyId) userWhere.companyId = companyId;
    if (shelterId) userWhere.shelterId = shelterId;
    const allUsers = await this.userRepo.find({ where: userWhere });
    if (allUsers.length === 0) return [];

    const roomWhere: any = {};
    if (companyId) roomWhere.companyId = companyId;
    if (shelterId) roomWhere.shelterId = shelterId;
    const rooms = await this.roomRepo.find({ where: roomWhere });

    const assignedIds = new Set<string>();
    rooms.forEach((room) =>
      (room.beds || []).forEach((b: any) => {
        if (b.assignedUserId != null) assignedIds.add(String(b.assignedUserId));
      }),
    );
    if (assignedIds.size === 0) return allUsers;
    return allUsers.filter((u) => {
      const eid = u.enrollId || String(u.id);
      return !assignedIds.has(String(eid));
    });
  }

  private async enrichWithShelterName(rooms: any[]) {
    if (!rooms || rooms.length === 0) return rooms;
    const shelterIds = [
      ...new Set(rooms.map((r) => r.shelterId).filter(Boolean)),
    ];
    const shelters =
      shelterIds.length > 0
        ? await this.shelterRepo
            .createQueryBuilder("s")
            .select(["s.id", "s.name", "s.code"])
            .where("s.id IN (:...ids)", { ids: shelterIds })
            .getMany()
        : [];
    const shelterMap = new Map(
      shelters.map((s) => [s.id, { name: s.name, code: s.code }]),
    );
    return rooms.map((r) => {
      const shelter = r.shelterId ? shelterMap.get(r.shelterId) : null;
      return {
        ...r,
        shelterName: shelter?.name ?? null,
        shelterCode: shelter?.code ?? null,
      };
    });
  }

  private async formatRoomWithUserDetails(room: Room | null) {
    if (!room) return null;
    const beds = await Promise.all(
      (room.beds || []).map(async (bed: any) => {
        let assignedUser: any = null;
        let caresId: string | null = null;
        if (bed.assignedUserId) {
          const user = await this.userRepo.findOne({
            where: { enrollId: String(bed.assignedUserId) },
          });
          if (user) {
            assignedUser = {
              enrollId: user.enrollId,
              staffNumber: user.staffNumber,
              name: user.name,
            };
            caresId = user.icCard || null;
          }
        }
        return {
          bedNumber: bed.bedNumber,
          status: bed.status || "vacant",
          assignedUserId: bed.assignedUserId || null,
          assignedClientName: bed.assignedClientName || null,
          caresId,
          assignedUser,
        };
      }),
    );
    return {
      id: room.id,
      roomNumber: room.roomNumber,
      floor: room.floor,
      beds,
    };
  }
}
