import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { LeaveRecord, LeaveRecordDocument } from './entities/leave-record.entity';
import { CreateLeaveRecordDto } from './dto/create-leave-record.dto';
import { BulkCreateLeaveRecordDto } from './dto/bulk-create-leave-record.dto';

@Injectable()
export class LeaveRecordsService {
  constructor(
    @InjectModel(LeaveRecord.name) private leaveRecordModel: Model<LeaveRecordDocument>,
  ) { }

  // Create single leave record
  async create(createLeaveRecordDto: CreateLeaveRecordDto): Promise<LeaveRecord> {
    const existing = await this.leaveRecordModel.findOne({ id: createLeaveRecordDto.id });
    if (existing) {
      const updated = await this.leaveRecordModel.findByIdAndUpdate(existing._id, createLeaveRecordDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update leave record');
      }
      return updated;
    }
    return this.leaveRecordModel.create(createLeaveRecordDto);
  }

  // Bulk create leave records
  async bulkCreate(bulkCreateDto: BulkCreateLeaveRecordDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const leaveRecordData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.leaveRecordModel.findOne({ id: leaveRecordData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.leaveRecordModel.findByIdAndUpdate(existing._id, leaveRecordData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.leaveRecordModel.create(leaveRecordData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${leaveRecordData.id}: ${error.message}`);
      }
    }

    return {
      message: 'Leave records processed successfully',
      results,
    };
  }

  // Get all leave records with pagination and facility filtering
  async findAll(page: number = 1, limit: number = 15, facilityId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};
    
    if (facilityId) {
      query.facilityId = facilityId;
    }

    const [rows, total] = await Promise.all([
      this.leaveRecordModel.find(query).sort({ startTimeStr: -1 }).skip(skip).limit(limit).exec(),
      this.leaveRecordModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      rows,
    };
  }

  // Get leave record by ID
  async findById(id: number) {
    return this.leaveRecordModel.findOne({ id }).exec();
  }

  // Get leave records by customer ID
  async findByCustomerId(customerId: number) {
    return this.leaveRecordModel.find({ customerId }).sort({ startTimeStr: -1 }).exec();
  }

  // Get leave records by staff ID
  async findByStaffId(staffId: number) {
    return this.leaveRecordModel.find({ staffId }).sort({ startTimeStr: -1 }).exec();
  }

  // Get leave records by date range with pagination and facility filtering
  async findByDateRange(startDate: string, endDate: string, page: number = 1, limit: number = 15, facilityId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {
      startTimeStr: {
        $gte: startDate,
        $lte: endDate,
      },
    };

    if (facilityId) {
      query.facilityId = facilityId;
    }

    const [rows, total] = await Promise.all([
      this.leaveRecordModel.find(query).sort({ startTimeStr: -1 }).skip(skip).limit(limit).exec(),
      this.leaveRecordModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      rows,
    };
  }

  // Get leave records by approval status (passed)
  async findByPassedStatus(passed: number) {
    return this.leaveRecordModel.find({ passed }).sort({ startTimeStr: -1 }).exec();
  }
}

