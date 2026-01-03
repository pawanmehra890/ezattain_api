import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CheckInCheckOut, CheckInCheckOutDocument } from './entities/check-in-check-out.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { Room, RoomDocument } from '../rooms/entities/room.entity';
import { StaffUser, StaffUserDocument } from '../users/entities/user.entity';

@Injectable()
export class CheckInCheckOutService {
  constructor(
    @InjectModel(CheckInCheckOut.name) private checkInCheckOutModel: Model<CheckInCheckOutDocument>,
    @InjectModel(Room.name) private roomModel: Model<RoomDocument>,
    @InjectModel(StaffUser.name) private userModel: Model<StaffUserDocument>,
  ) {}

  // Get all beds by room number - ONLY OCCUPIED BEDS
  async getBedsByRoomNumber(roomNumber: string) {
    const room = await this.roomModel.findOne({ roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${roomNumber} not found`);
    }

    // Filter only occupied beds (beds with assignedUserId)
    const occupiedBeds = room.beds
      .filter(bed => bed.assignedUserId) // Only occupied beds
      .map(bed => ({
        bedNumber: bed.bedNumber,
        isActive: bed.isActive,
        assignedUserId: bed.assignedUserId,
        status: 'occupied',
      }));

    return {
      roomId: room._id.toString(),
      roomNumber: room.roomNumber,
      floor: room.floor,
      totalOccupiedBeds: occupiedBeds.length,
      beds: occupiedBeds,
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
      return {
        bedNumber: bed.bedNumber,
        isActive: bed.isActive,
        status: 'available',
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
      isActive: bed.isActive,
      status: 'occupied',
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
  async checkIn(checkInDto: CheckInDto) {
    const room = await this.roomModel.findOne({ roomNumber: checkInDto.roomNumber }).exec();
    if (!room) {
      throw new NotFoundException(`Room with number ${checkInDto.roomNumber} not found`);
    }

    const bed = room.beds.find(b => b.bedNumber === checkInDto.bedNumber);
    if (!bed) {
      throw new NotFoundException(`Bed with number ${checkInDto.bedNumber} not found in room ${checkInDto.roomNumber}`);
    }

    if (!bed.isActive) {
      throw new BadRequestException({
        message: `Cannot check in to bed ${checkInDto.bedNumber} because it is inactive. Please activate the bed first.`,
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
    // If bed is not occupied, assign user to bed
    if (!bed.assignedUserId) {
      bed.assignedUserId = checkInDto.enrollId;
      await room.save();
    }

    // Record check-in
    const checkInRecord = new this.checkInCheckOutModel({
      roomNumber: checkInDto.roomNumber,
      roomId: room._id.toString(),
      bedNumber: checkInDto.bedNumber,
      enrollId: checkInDto.enrollId,
      staffNumber: user.staffNumber,
      userName: user.name,
      departmentId: user.departmentId,
      email: user.email,
      phone: user.phone,
      action: 'check-in',
      attendanceTime: new Date(),
    });
    await checkInRecord.save();

    return {
      message: 'Check-in successful',
      checkInRecord: {
        id: checkInRecord._id,
        roomNumber: checkInRecord.roomNumber,
        bedNumber: checkInRecord.bedNumber,
        userName: checkInRecord.userName,
        action: checkInRecord.action,
        attendanceTime: checkInRecord.attendanceTime,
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
  async checkOut(checkOutDto: CheckOutDto) {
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

    // Unassign user from bed
    const assignedUserId = bed.assignedUserId;
    bed.assignedUserId = undefined;
    await room.save();

    // Record check-out
    const checkOutRecord = new this.checkInCheckOutModel({
      roomNumber: checkOutDto.roomNumber,
      roomId: room._id.toString(),
      bedNumber: checkOutDto.bedNumber,
      enrollId: checkOutDto.enrollId,
      staffNumber: user.staffNumber,
      userName: user.name,
      departmentId: user.departmentId,
      email: user.email,
      phone: user.phone,
      action: 'check-out',
      attendanceTime: new Date(),
    });
    await checkOutRecord.save();

    return {
      message: 'Check-out successful',
      checkOutRecord: {
        id: checkOutRecord._id,
        roomNumber: checkOutRecord.roomNumber,
        bedNumber: checkOutRecord.bedNumber,
        userName: checkOutRecord.userName,
        action: checkOutRecord.action,
        attendanceTime: checkOutRecord.attendanceTime,
      },
      bed: {
        bedNumber: bed.bedNumber,
        status: 'available',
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

