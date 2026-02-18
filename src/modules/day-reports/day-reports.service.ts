import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DayReport, DayReportDocument } from './entities/day-report.entity';
import { CreateDayReportDto } from './dto/create-day-report.dto';
import { BulkCreateDayReportDto } from './dto/bulk-create-day-report.dto';

@Injectable()
export class DayReportsService {
  constructor(
    @InjectModel(DayReport.name) private dayReportModel: Model<DayReportDocument>,
  ) {}

  // Create single day report record
  async create(createDayReportDto: CreateDayReportDto): Promise<DayReport> {
    const existing = await this.dayReportModel.findOne({ id: createDayReportDto.id });
    if (existing) {
      const updated = await this.dayReportModel.findByIdAndUpdate(existing._id, createDayReportDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update day report record');
      }
      return updated;
    }
    return this.dayReportModel.create(createDayReportDto);
  }

  // Bulk create day report records
  async bulkCreate(bulkCreateDto: BulkCreateDayReportDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const dayReportData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.dayReportModel.findOne({ id: dayReportData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.dayReportModel.findByIdAndUpdate(existing._id, dayReportData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.dayReportModel.create(dayReportData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${dayReportData.id}: ${error.message}`);
      }
    }

    return {
      message: 'Day report records processed successfully',
      results,
    };
  }

  // Get all day reports with pagination and facility filtering
  async findAll(page: number = 1, limit: number = 15, facilityId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {};
    
    if (facilityId) {
      query.facilityId = facilityId;
    }

    const [rows, total] = await Promise.all([
      this.dayReportModel.find(query).sort({ dateStr: -1 }).skip(skip).limit(limit).exec(),
      this.dayReportModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      rows,
    };
  }

  // Get day report by ID
  async findById(id: number) {
    return this.dayReportModel.findOne({ id }).exec();
  }

  // Get day reports by customer ID
  async findByCustomerId(customerId: number) {
    return this.dayReportModel.find({ customerId }).sort({ dateStr: -1 }).exec();
  }

  // Get day reports by staff ID
  async findByStaffId(staffId: number) {
    return this.dayReportModel.find({ staffId }).sort({ dateStr: -1 }).exec();
  }

  // Get day reports by date range with pagination and facility filtering
  async findByDateRange(startDate: string, endDate: string, page: number = 1, limit: number = 15, facilityId?: string) {
    const skip = (page - 1) * limit;
    const query: any = {
      dateStr: {
        $gte: startDate,
        $lte: endDate,
      },
    };

    if (facilityId) {
      query.facilityId = facilityId;
    }

    const [rows, total] = await Promise.all([
      this.dayReportModel.find(query).sort({ dateStr: -1 }).skip(skip).limit(limit).exec(),
      this.dayReportModel.countDocuments(query).exec(),
    ]);

    return {
      total,
      page,
      limit,
      rows,
    };
  }

  // Get day reports by department ID
  async findByDepartmentId(departmentId: number) {
    return this.dayReportModel.find({ departmentId }).sort({ dateStr: -1 }).exec();
  }
}

