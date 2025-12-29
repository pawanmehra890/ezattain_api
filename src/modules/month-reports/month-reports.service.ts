import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { MonthReport, MonthReportDocument } from './entities/month-report.entity';
import { CreateMonthReportDto } from './dto/create-month-report.dto';
import { BulkCreateMonthReportDto } from './dto/bulk-create-month-report.dto';

@Injectable()
export class MonthReportsService {
  constructor(
    @InjectModel(MonthReport.name) private monthReportModel: Model<MonthReportDocument>,
  ) {}

  // Create single month report record
  async create(createMonthReportDto: CreateMonthReportDto): Promise<MonthReport> {
    const existing = await this.monthReportModel.findOne({ id: createMonthReportDto.id });
    if (existing) {
      const updated = await this.monthReportModel.findByIdAndUpdate(existing._id, createMonthReportDto, {
        new: true,
      });
      if (!updated) {
        throw new Error('Failed to update month report record');
      }
      return updated;
    }
    return this.monthReportModel.create(createMonthReportDto);
  }

  // Bulk create month report records
  async bulkCreate(bulkCreateDto: BulkCreateMonthReportDto) {
    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const monthReportData of bulkCreateDto.rows) {
      try {
        // Check if record with same ID already exists (duplicate check)
        const existing = await this.monthReportModel.findOne({ id: monthReportData.id });
        if (existing) {
          // Duplicate found - UPDATE existing record instead of creating new one
          await this.monthReportModel.findByIdAndUpdate(existing._id, monthReportData, {
            new: true,
          });
          results.updated++;
        } else {
          // New record - CREATE it
          await this.monthReportModel.create(monthReportData);
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing record ID ${monthReportData.id}: ${error.message}`);
      }
    }

    return {
      message: 'Month report records processed successfully',
      results,
    };
  }

  // Get all month reports
  async findAll() {
    return this.monthReportModel.find().sort({ month: -1 }).exec();
  }

  // Get month report by ID
  async findById(id: number) {
    return this.monthReportModel.findOne({ id }).exec();
  }

  // Get month reports by customer ID
  async findByCustomerId(customerId: number) {
    return this.monthReportModel.find({ customerId }).sort({ month: -1 }).exec();
  }

  // Get month reports by staff ID
  async findByStaffId(staffId: number) {
    return this.monthReportModel.find({ staffId }).sort({ month: -1 }).exec();
  }

  // Get month reports by month
  async findByMonth(month: string) {
    return this.monthReportModel.find({ month }).sort({ staffName: 1 }).exec();
  }

  // Get month reports by department name
  async findByDepartmentName(departmentName: string) {
    return this.monthReportModel.find({ departmentName }).sort({ month: -1 }).exec();
  }
}

