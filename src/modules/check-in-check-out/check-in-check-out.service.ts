import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CheckInCheckOut, CheckInCheckOutDocument } from './entities/check-in-check-out.entity';
import { Attendance, AttendanceDocument } from '../attendance/entities/attendance.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { StaffUser, StaffUserDocument } from '../users/entities/user.entity';
import { Employee, EmployeeDocument } from '../employees/entities/employee.entity';
import { Shelter, ShelterDocument } from '../shelters/entities/shelter.entity';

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
  ) { }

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
  async getBedsByRoomNumber(roomNumber: string) {
    const room = await this.roomModel.findOne({ roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${roomNumber} not found`);
    }

    // Return all beds with their status
    const allBeds = room.beds.map(bed => {
      // Determine bed status: occupied > out of order > vacant
      let bedStatus = bed.status || 'vacant';
      if (bed.assignedUserId) {
        bedStatus = 'occupied';
      }

      return {
        bedNumber: bed.bedNumber,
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
  async getUserDetailsByBed(roomNumber: string, bedNumber: string) {
    const room = await this.roomModel.findOne({ roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${roomNumber} not found`);
    }

    const bed = room.beds.find(b => b.bedNumber === bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${bedNumber} not found in room ${roomNumber}`);
    }

    if (!bed.assignedUserId) {
      // Determine bed status: out of order > vacant
      const bedStatus = bed.status || 'vacant';
      return {
        bedNumber: bed.bedNumber,
        status: bedStatus,
        assignedUser: null,
        message: 'This bed is not assigned to any user',
      };
    }

    // Get user details
    const user = await this.userModel.findOne({ enrollId: bed.assignedUserId.toString() }).exec();
    if (!user) {
      throw new NotFoundException(`User with enrollId ${bed.assignedUserId} not found`);
    }

    return {
      bedNumber: bed.bedNumber,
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
    const room = await this.roomModel.findOne({ roomNumber: checkInDto.roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${checkInDto.roomNumber} not found`);
    }

    const bed = room.beds.find(b => b.bedNumber === checkInDto.bedNumber);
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

    // Save to attendance table with source='manual' and action='arrive' (inout=0)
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
      bedNumber: checkInDto.bedNumber,
      deptId: user.departmentId,
      deptName: user.departmentId ? `Department ${user.departmentId}` : undefined,
      customerId: user.customerId,
      shelterId: room.shelterId,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
    });
    await attendanceRecord.save();

    return {
      message: 'Arrival recorded successfully',
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: attendanceRecord.bedNumber,
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: attendanceRecord.inout, // 0 = arrive
      },
      bed: {
        bedNumber: bed.bedNumber,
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
    const room = await this.roomModel.findOne({ roomNumber: checkOutDto.roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${checkOutDto.roomNumber} not found`);
    }

    const bed = room.beds.find(b => b.bedNumber === checkOutDto.bedNumber);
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
      bedNumber: checkOutDto.bedNumber,
      deptId: user.departmentId,
      deptName: user.departmentId ? `Department ${user.departmentId}` : undefined,
      customerId: user.customerId,
      shelterId: room.shelterId,
      createdByType: creatorInfo.createdByType,
      createdById: creatorInfo.createdById,
      createdByName: creatorInfo.createdByName,
    });
    await attendanceRecord.save();

    return {
      message: 'Departure recorded successfully',
      attendanceRecord: {
        id: attendanceRecord.id,
        roomNumber: attendanceRecord.roomNumber,
        bedNumber: attendanceRecord.bedNumber,
        staffName: attendanceRecord.staffName,
        source: attendanceRecord.source,
        arriveTimeStr: attendanceRecord.arriveTimeStr,
        inout: attendanceRecord.inout, // 1 = departure
      },
      bed: {
        bedNumber: bed.bedNumber,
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

