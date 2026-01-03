import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Attendance, AttendanceDocument } from './entities/attendance.entity';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { BulkCreateAttendanceDto } from './dto/bulk-create-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectModel(Attendance.name) private attendanceModel: Model<AttendanceDocument>,
  ) { }



  // Create single attendance record
  async create(createAttendanceDto: CreateAttendanceDto): Promise<Attendance> {
    // Check if record with same id exists, update if exists
    const existing = await this.attendanceModel.findOne({ id: createAttendanceDto.id });
    if (existing) {
      const updated = await this.attendanceModel.findByIdAndUpdate(existing._id, createAttendanceDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update attendance record');
      }
      return updated;
    }
    return this.attendanceModel.create(createAttendanceDto);
  }

  // Bulk create attendance records
  async bulkCreate(bulkCreateDto: BulkCreateAttendanceDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const attendanceData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.attendanceModel.findOne({ id: attendanceData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.attendanceModel.findByIdAndUpdate(existing._id, attendanceData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.attendanceModel.create(attendanceData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${attendanceData.id}: ${error.message}`);
      }
    }

    return {
      message: 'Attendance records processed successfully',
      results,
    };
  }

  // Get all attendance records with pagination (filtered by shelterId if provided)
  async findAll(page: number = 1, limit: number = 10, shelterId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};
    if (shelterId) {
      query.shelterId = shelterId;
    }
    const [rows, total] = await Promise.all([
      this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).skip(skip).limit(limit).exec(),
      this.attendanceModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      rows,
    };
  }

  // Get attendance by staff ID (filtered by shelterId if provided)
  async findByStaffId(staffId: number, shelterId?: string) {
    const query: any = { staffId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }

  // Get attendance by staff number (filtered by shelterId if provided)
  async findByStaffNumber(staffNumber: string, shelterId?: string) {
    const query: any = { staffNumber };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }

  // Get attendance by date range (filtered by shelterId if provided)
  async findByDateRange(startDate: string, endDate: string, shelterId?: string) {
    const query: any = {
      arriveTimeStr: {
        $gte: startDate,
        $lte: endDate,
      },
    };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    return this.attendanceModel
      .find(query)
      .sort({ arriveTimeStr: -1 })
      .exec();
  }

  // Get attendance by customer ID (filtered by shelterId if provided)
  async findByCustomerId(customerId: number, shelterId?: string) {
    const query: any = { customerId };
    if (shelterId) {
      query.shelterId = shelterId;
    }
    return this.attendanceModel.find(query).sort({ arriveTimeStr: -1 }).exec();
  }
}

