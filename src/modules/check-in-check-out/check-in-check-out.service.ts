import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CheckInCheckOut, CheckInCheckOutDocument } from './entities/check-in-check-out.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { StaffUser, StaffUserDocument } from '../users/entities/user.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';
import { ClientPass, ClientPassDocument } from '../passes/entities/client-pass.entity';

@Injectable()
export class CheckInCheckOutService {
  private readonly logger = new Logger(CheckInCheckOutService.name);

  constructor(
    @InjectModel(CheckInCheckOut.name) private checkInCheckOutModel: Model<CheckInCheckOutDocument>,
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
    @InjectModel(Employee.name) private employeeModel: Model<EmployeeDocument>,
    @InjectModel(Shelter.name) private shelterModel: Model<ShelterDocument>,
    @InjectModel(ClientPass.name) private clientPassModel: Model<ClientPassDocument>,
  ) { }

  /**
   * Check whether a given arrival time falls within an active pass window for the client.
   * Returns 'onTime' if covered by a pass, null if no pass exists (i.e. curfew violation).
   * This is used to stamp remark='curfew' on arrival records when no pass covers them.
   */
  private async getPassCoverageForArrival(
    enrollId: number,
    shelterIdObj: Types.ObjectId,
    arrivalDate: Date,
  ): Promise<'onTime' | null> {
    const dateStr = `${arrivalDate.getFullYear()}-${String(arrivalDate.getMonth() + 1).padStart(2, '0')}-${String(arrivalDate.getDate()).padStart(2, '0')}`;
    const arrivalDayStart = new Date(arrivalDate.getFullYear(), arrivalDate.getMonth(), arrivalDate.getDate(), 0, 0, 0);
    const arrivalDayEnd = new Date(arrivalDate.getFullYear(), arrivalDate.getMonth(), arrivalDate.getDate(), 23, 59, 59);

    const passes = await this.clientPassModel
      .find({
        enrollId,
        shelterId: { $in: [shelterIdObj, shelterIdObj.toString()] },
        startDate: { $lte: arrivalDayEnd },
        endDate: { $gte: arrivalDayStart },
      })
      .lean()
      .exec();

    if (passes.length === 0) return null;

    const attMinutes = arrivalDate.getHours() * 60 + arrivalDate.getMinutes();
    for (const pass of passes) {
      const [sh, sm] = (pass.startTime || '00:00').split(':').map(Number);
      const [eh, em] = (pass.endTime || '23:59').split(':').map(Number);
      if (attMinutes >= sh * 60 + sm && attMinutes <= eh * 60 + em) {
        return 'onTime';
      }
    }
    // Pass exists for the day but arrival is outside all pass windows → still a curfew violation
    return null;
  }

  // Helper method to convert numeric bed suffix to letter (e.g., "201-1" -> "201-A", "201-2" -> "201-B")
  private convertBedNumberToLetter(bedNumber: string): string {
    // Check if bed number matches pattern like "201-1", "201-2", etc.
    const match = bedNumber.match(/^(.+)-(\d+)$/);
    if (match) {
      const roomPart = match[1]; // e.g., "201"
      const numericSuffix = parseInt(match[2], 10); // e.g., 1, 2, 3

      // Convert number to letter (1 -> A, 2 -> B, 3 -> C, etc.)
      if (numericSuffix >= 1 && numericSuffix <= 26) {
        const letter = String.fromCharCode(64 + numericSuffix); // 65 is 'A', so 64 + 1 = 'A'
        return `${roomPart}-${letter}`;
      }
    }
    // If pattern doesn't match or number is out of range, return original
    return bedNumber;
  }

  // Helper method to convert letter bed suffix to number (e.g., "201-A" -> "201-1", "201-B" -> "201-2")
  private convertBedNumberToNumeric(bedNumber: string): string {
    // Check if bed number matches pattern like "201-A", "201-B", etc.
    const match = bedNumber.match(/^(.+)-([A-Z])$/);
    if (match) {
      const roomPart = match[1]; // e.g., "201"
      const letterSuffix = match[2]; // e.g., "A", "B", "C"

      // Convert letter to number (A -> 1, B -> 2, C -> 3, etc.)
      const numericSuffix = letterSuffix.charCodeAt(0) - 64; // 'A' is 65, so 65 - 64 = 1
      if (numericSuffix >= 1 && numericSuffix <= 26) {
        return `${roomPart}-${numericSuffix}`;
      }
    }
    // If pattern doesn't match, return original (might already be numeric format)
    return bedNumber;
  }

  // Helper method to get creator information from user token
  private async getCreatorInfo(user: any): Promise<{ createdByType: string; createdById: string; createdByName: string }> {
    if (!user) {
      return {
        createdByType: 'unknown',
        createdById: '',
        createdByName: 'Unknown',
      };
    }

    const userRole = user.role;
    const userEmail = user.email;

    if (userRole === 'staff' && user.employeeId) {
      // Employee created the record
      try {
        const employee = await this.employeeModel.findById(user.employeeId).lean().exec();
        if (employee) {
          return {
            createdByType: 'employee',
            createdById: user.employeeId,
            createdByName: employee.fullName || userEmail || 'Employee',
          };
        }
      } catch (error) {
        this.logger.warn(`Failed to fetch employee ${user.employeeId}: ${error.message}`);
      }
      return {
        createdByType: 'employee',
        createdById: user.employeeId,
        createdByName: userEmail || 'Employee',
      };
    } else if (userRole === 'shelter' && user.shelterId) {
      // Shelter created the record
      try {
        const shelter = await this.shelterModel.findById(user.shelterId).lean().exec();
        if (shelter) {
          return {
            createdByType: 'shelter',
            createdById: user.shelterId,
            createdByName: shelter.name || userEmail || 'Shelter',
          };
        }
      } catch (error) {
        this.logger.warn(`Failed to fetch shelter ${user.shelterId}: ${error.message}`);
      }
      return {
        createdByType: 'shelter',
        createdById: user.shelterId,
        createdByName: userEmail || 'Shelter',
      };
    }

    // Fallback
    return {
      createdByType: userRole || 'unknown',
      createdById: user.employeeId || user.shelterId || '',
      createdByName: userEmail || 'Unknown',
    };
  }

  // Get all beds by room number - ALL BEDS (vacant, occupied, and out of order)
  // shelterId is required to differentiate rooms with the same number across different shelters
  async getBedsByRoomNumber(roomNumber: string, shelterId?: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required. Room lookup requires shelterId to differentiate rooms with the same number across different shelters.');
    }

    const query: any = {
      roomNumber,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };

    // Filter by shelterId - required to get the correct room
    if (Types.ObjectId.isValid(shelterId)) {
      query.shelterId = new Types.ObjectId(shelterId);
    } else {
      query.shelterId = shelterId;
    }

    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${roomNumber} not found for this shelter`);
    }

    // Return all beds with their status
    const allBeds = room.beds.map(bed => {
      // Determine bed status: occupied > out of order > vacant
      let bedStatus = bed.status || 'vacant';
      if (bed.assignedUserId) {
        bedStatus = 'occupied';
      }

      // Convert numeric bed suffix to letter (e.g., "201-1" -> "201-A")
      const displayBedNumber = this.convertBedNumberToLetter(bed.bedNumber);

      return {
        bedNumber: displayBedNumber,
        status: bedStatus,
        assignedUserId: bed.assignedUserId || null,
        assignedClientName: bed.assignedClientName || null,
      };
    });

    return {
      roomId: room._id.toString(),
      roomNumber: room.roomNumber,
      floor: room.floor,
      totalBeds: allBeds.length,
      occupiedBeds: allBeds.filter(bed => bed.status === 'occupied').length,
      vacantBeds: allBeds.filter(bed => bed.status === 'vacant').length,
      outOfOrderBeds: allBeds.filter(bed => bed.status === 'out of order').length,
      beds: allBeds,
    };
  }

  // Get user details by bed (when bed is selected)
  // shelterId is required to differentiate rooms with the same number across different shelters
  async getUserDetailsByBed(roomNumber: string, bedNumber: string, shelterId?: string) {
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required. Room lookup requires shelterId to differentiate rooms with the same number across different shelters.');
    }

    const query: any = {
      roomNumber,
      deletedAt: { $exists: false } // Exclude deleted rooms
    };

    // Filter by shelterId - required to get the correct room
    if (Types.ObjectId.isValid(shelterId)) {
      query.shelterId = new Types.ObjectId(shelterId);
    } else {
      query.shelterId = shelterId;
    }

    const room = await this.roomModel.findOne(query).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${roomNumber} not found for this shelter`);
    }

    // Convert letter format to numeric format for database lookup (e.g., "201-A" -> "201-1")
    const numericBedNumber = this.convertBedNumberToNumeric(bedNumber);
    const bed = room.beds.find(b => b.bedNumber === numericBedNumber || b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in room ${roomNumber}`);
    }

    if (!bed.assignedUserId) {
      // Determine bed status: out of order > vacant
      const bedStatus = bed.status || 'vacant';
      // Convert to letter format for display
      const displayBedNumber = this.convertBedNumberToLetter(bed.bedNumber);
      return {
        bedNumber: displayBedNumber,
        status: bedStatus,
        assignedUser: null,
        message: 'This bed is not assigned to any user',
      };
    }

    // Get user details - filter by shelterId if provided
    const userQuery: any = { enrollId: bed.assignedUserId.toString() };
    if (shelterId) {
      // Handle both ObjectId and string formats for shelterId
      if (Types.ObjectId.isValid(shelterId)) {
        userQuery.shelterId = new Types.ObjectId(shelterId);
      } else {
        userQuery.shelterId = shelterId;
      }
    }

    const user = await this.userModel.findOne(userQuery).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${bed.assignedUserId} not found${shelterId ? ' for this shelter' : ''}`);
    }

    // Convert to letter format for display
    const displayBedNumber = this.convertBedNumberToLetter(bed.bedNumber);
    return {
      bedNumber: displayBedNumber,
      status: 'occupied', // Bed is occupied when assigned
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

  // Check-in: Assign user to bed and record check-in
  async checkIn(checkInDto: CheckInDto, requestUser?: any) {
    // Get shelterId from user token - required to differentiate rooms with same number across shelters
    const shelterId = requestUser?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required. Room lookup requires shelterId to differentiate rooms with the same number across different shelters.');
    }

    // Convert shelterId to ObjectId for query
    const shelterObjectId = Types.ObjectId.isValid(shelterId)
      ? new Types.ObjectId(shelterId)
      : shelterId;

    // Find room by roomNumber AND shelterId - this ensures we get the correct room even if multiple shelters have the same room number
    const room = await this.roomModel.findOne({
      roomNumber: checkInDto.roomNumber,
      shelterId: shelterObjectId,
      deletedAt: { $exists: false } // Exclude deleted rooms
    }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${checkInDto.roomNumber} not found for this shelter`);
    }

    // Convert letter format to numeric format for database lookup (e.g., "201-A" -> "201-1")
    const numericBedNumber = this.convertBedNumberToNumeric(checkInDto.bedNumber);
    const bed = room.beds.find(b => b.bedNumber === numericBedNumber || b.bedNumber === checkInDto.bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${checkInDto.bedNumber} not found in room ${checkInDto.roomNumber}`);
    }

    if (bed.status === 'out of order') {
      throw new BadRequestException({
        message: `Cannot check in to bed ${checkInDto.bedNumber} because it is out of order. Please set the bed status to vacant first.`,
      });
    }

    // Verify user exists
    const user = await this.userModel.findOne({ enrollId: checkInDto.enrollId.toString() }).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${checkInDto.enrollId} not found`);
    }

    // Check if bed is already occupied by a DIFFERENT user
    if (bed.assignedUserId && bed.assignedUserId !== checkInDto.enrollId) {
      throw new BadRequestException({
        message: `Bed ${checkInDto.bedNumber} is already occupied by another user. Please select a different bed.`,
      });
    }

    // If bed is already occupied by the same user, allow check-in (multiple check-ins allowed like hotel attendance)
    // If bed is not occupied, assign user to bed (DO NOT change bed status)
    if (!bed.assignedUserId) {
      bed.assignedUserId = checkInDto.enrollId;
      // Don't change bed status - it remains as 'vacant' or 'out of order'
      await room.save();
    }

    // Get shelterId from room (required field)
    if (!room.shelterId) {
      throw new BadRequestException({
        message: `Room ${checkInDto.roomNumber} is not associated with a shelter. Cannot proceed with check-in.`,
      });
    }

    // Record check-in
    // Ensure userName is set (required field)
    if (!user.name) {
      throw new BadRequestException({
        message: `User with enrollId ${checkInDto.enrollId} does not have a name. Cannot proceed with check-in.`,
      });
    }

    // Use provided date/time or current date/time
    const attendanceTime = checkInDto.attendanceTime
      ? new Date(checkInDto.attendanceTime)
      : new Date();

    // Format date/time for arriveTimeStr (YYYY-MM-DD HH:mm:ss)
    const year = attendanceTime.getFullYear();
    const month = String(attendanceTime.getMonth() + 1).padStart(2, '0');
    const day = String(attendanceTime.getDate()).padStart(2, '0');
    const hours = String(attendanceTime.getHours()).padStart(2, '0');
    const minutes = String(attendanceTime.getMinutes()).padStart(2, '0');
    const seconds = String(attendanceTime.getSeconds()).padStart(2, '0');
    const arriveTimeStr = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

    // Generate unique ID for manual attendance (use timestamp + enrollId)
    const uniqueId = Date.now() * 1000 + checkInDto.enrollId;

    // Get creator information from token
    const creatorInfo = await this.getCreatorInfo(requestUser);

    // Determine curfew remark: if no active pass covers this arrival time → remark='curfew'
    const passCoverage = await this.getPassCoverageForArrival(
      checkInDto.enrollId,
      shelterObjectId,
      attendanceTime,
    );
    const curfewRemark = passCoverage === null ? 'curfew' : undefined;

    // Save to attendance table with source='manual' and action='arrive' (inout=0)
    // Use bed.bedNumber (stored format) for consistency in database
    const attendanceRecord = new this.attendanceModel({
      id: uniqueId,
      staffId: checkInDto.enrollId, // Use enrollId as staffId
      staffNumber: user.staffNumber || checkInDto.enrollId.toString(),
      enrollId: checkInDto.enrollId,
      staffName: user.name,
      type: 0,
      arriveTime: attendanceTime.getTime(), // Store as Unix timestamp (milliseconds)
      arriveTimeStr: arriveTimeStr,
      inout: 0, // 0 = arrive/arrival
      mode: null,
      event: 0,
      source: 'manual', // Mark as manual entry
      roomNumber: checkInDto.roomNumber,
      bedNumber: bed.bedNumber, // Use stored bed number (numeric format)
      deptId: user.departmentId,
      deptName: user.departmentId ? `Department ${user.departmentId}` : undefined,
      customerId: user.customerId,
      shelterId: room.shelterId ? (room.shelterId instanceof Types.ObjectId ? room.shelterId : new Types.ObjectId(String(room.shelterId))) : undefined,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
      remark: curfewRemark, // 'curfew' when arrival is not covered by any active pass
    });
    await attendanceRecord.save();

    // Convert to letter format for display
    const displayBedNumber = this.convertBedNumberToLetter(bed.bedNumber);
    return {
      message: 'Arrival recorded successfully',
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: displayBedNumber,
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: attendanceRecord.inout, // 0 = arrive
      },
      bed: {
        bedNumber: displayBedNumber,
        status: 'occupied',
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

  // Check-out: Unassign user from bed and record check-out
  async checkOut(checkOutDto: CheckOutDto, requestUser?: any) {
    // Get shelterId from user token - required to differentiate rooms with same number across shelters
    const shelterId = requestUser?.shelterId;
    if (!shelterId) {
      throw new BadRequestException('Shelter ID is required. Room lookup requires shelterId to differentiate rooms with the same number across different shelters.');
    }

    // Convert shelterId to ObjectId for query
    const shelterObjectId = Types.ObjectId.isValid(shelterId)
      ? new Types.ObjectId(shelterId)
      : shelterId;

    // Find room by roomNumber AND shelterId - this ensures we get the correct room even if multiple shelters have the same room number
    const room = await this.roomModel.findOne({
      roomNumber: checkOutDto.roomNumber,
      shelterId: shelterObjectId,
      deletedAt: { $exists: false } // Exclude deleted rooms
    }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${checkOutDto.roomNumber} not found for this shelter`);
    }

    // Convert letter format to numeric format for database lookup (e.g., "201-A" -> "201-1")
    const numericBedNumber = this.convertBedNumberToNumeric(checkOutDto.bedNumber);
    const bed = room.beds.find(b => b.bedNumber === numericBedNumber || b.bedNumber === checkOutDto.bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${checkOutDto.bedNumber} not found in room ${checkOutDto.roomNumber}`);
    }

    if (!bed.assignedUserId) {
      throw new BadRequestException({
        message: `Bed ${checkOutDto.bedNumber} is not occupied. Cannot check out.`,
      });
    }

    if (bed.assignedUserId !== checkOutDto.enrollId) {
      throw new BadRequestException({
        message: `Bed ${checkOutDto.bedNumber} is occupied by a different user.`,
      });
    }

    // Get user details before unassigning
    const user = await this.userModel.findOne({ enrollId: checkOutDto.enrollId.toString() }).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${checkOutDto.enrollId} not found`);
    }

    // Store assignedUserId for attendance record, but DON'T remove it from bed
    const assignedUserId = bed.assignedUserId;
    // Don't touch the bed data at all - keep assignedUserId and status as-is
    // await room.save(); // No need to save since we're not changing anything

    // Get shelterId from room (required field)
    if (!room.shelterId) {
      throw new BadRequestException({
        message: `Room ${checkOutDto.roomNumber} is not associated with a shelter. Cannot proceed with check-out.`,
      });
    }

    // Record check-out
    // Ensure userName is set (required field)
    if (!user.name) {
      throw new BadRequestException({
        message: `User with enrollId ${checkOutDto.enrollId} does not have a name. Cannot proceed with check-out.`,
      });
    }

    // Use provided date/time or current date/time
    const attendanceTime = checkOutDto.attendanceTime
      ? new Date(checkOutDto.attendanceTime)
      : new Date();

    // Format date/time for arriveTimeStr (YYYY-MM-DD HH:mm:ss)
    const year = attendanceTime.getFullYear();
    const month = String(attendanceTime.getMonth() + 1).padStart(2, '0');
    const day = String(attendanceTime.getDate()).padStart(2, '0');
    const hours = String(attendanceTime.getHours()).padStart(2, '0');
    const minutes = String(attendanceTime.getMinutes()).padStart(2, '0');
    const seconds = String(attendanceTime.getSeconds()).padStart(2, '0');
    const arriveTimeStr = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

    // Generate unique ID for manual attendance (use timestamp + enrollId)
    const uniqueId = Date.now() * 1000 + checkOutDto.enrollId;

    // Get creator information from token
    const creatorInfo = await this.getCreatorInfo(requestUser);

    // Save to attendance table with source='manual' and action='departure' (inout=1)
    // Use bed.bedNumber (stored format) for consistency in database
    const attendanceRecord = new this.attendanceModel({
      id: uniqueId,
      staffId: checkOutDto.enrollId, // Use enrollId as staffId
      staffNumber: user.staffNumber || checkOutDto.enrollId.toString(),
      enrollId: checkOutDto.enrollId,
      staffName: user.name,
      type: 0,
      arriveTime: attendanceTime.getTime(), // Store as Unix timestamp (milliseconds)
      arriveTimeStr: arriveTimeStr,
      inout: 1, // 1 = departure/check-out
      mode: null,
      event: 0,
      source: 'manual', // Mark as manual entry
      roomNumber: checkOutDto.roomNumber,
      bedNumber: bed.bedNumber, // Use stored bed number (numeric format)
      deptId: user.departmentId,
      deptName: user.departmentId ? `Department ${user.departmentId}` : undefined,
      customerId: user.customerId,
      shelterId: room.shelterId ? (room.shelterId instanceof Types.ObjectId ? room.shelterId : new Types.ObjectId(String(room.shelterId))) : undefined,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
    });
    await attendanceRecord.save();

    // Convert to letter format for display
    const displayBedNumber = this.convertBedNumberToLetter(bed.bedNumber);
    return {
      message: 'Departure recorded successfully',
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: displayBedNumber,
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: attendanceRecord.inout, // 1 = departure
      },
      bed: {
        bedNumber: displayBedNumber,
        status: bed.status, // Return actual bed status (vacant or out of order)
        assignedUser: null,
      },
    };
  }

  // Get all check-in/check-out history
  async getAllCheckInCheckOutHistory() {
    const records = await this.checkInCheckOutModel
      .find()
      .sort({ attendanceTime: -1 }) // Most recent first
      .exec();

    return {
      totalRecords: records.length,
      records: records.map(record => ({
        id: record._id,
        roomNumber: record.roomNumber,
        bedNumber: record.bedNumber,
        enrollId: record.enrollId,
        staffNumber: record.staffNumber,
        userName: record.userName,
        departmentId: record.departmentId,
        email: record.email,
        phone: record.phone,
        action: record.action, // 'check-in' or 'check-out'
        attendanceTime: record.attendanceTime,
        createdAt: (record as any).createdAt,
      })),
    };
  }
}

