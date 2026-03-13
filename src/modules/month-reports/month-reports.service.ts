import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MonthReport } from './entities/month-report.entity';
import { CreateMonthReportDto } from './dto/create-month-report.dto';
import { BulkCreateMonthReportDto } from './dto/bulk-create-month-report.dto';

@Injectable()
export class MonthReportsService {
  constructor(
    @InjectRepository(MonthReport) private monthReportRepo: Repository<MonthReport>,
  ) {}

  async create(createMonthReportDto: CreateMonthReportDto): Promise<MonthReport> {
    const existing = createMonthReportDto.id != null
      ? await this.monthReportRepo.findOne({ where: { reportId: Number(createMonthReportDto.id) } })
      : null;
    if (existing) { Object.assign(existing, createMonthReportDto); return this.monthReportRepo.save(existing); }
    return this.monthReportRepo.save(this.monthReportRepo.create(createMonthReportDto as any)) as unknown as Promise<MonthReport>;
  }

  async bulkCreate(bulkCreateDto: BulkCreateMonthReportDto) {
    const results = { created: 0, updated: 0, errors: [] as string[] };
    for (const data of bulkCreateDto.rows) {
      try {
        const existing = data.id != null
          ? await this.monthReportRepo.findOne({ where: { reportId: Number(data.id) } })
          : null;
        if (existing) { Object.assign(existing, data); await this.monthReportRepo.save(existing); results.updated++; }
        else { await this.monthReportRepo.save(this.monthReportRepo.create(data as any)); results.created++; }
      } catch (error) { results.errors.push(`Error processing record ID ${data.id}: ${error.message}`); }
    }
    return { message: 'Month report records processed successfully', results };
  }

  async findAll() {
    return this.monthReportRepo.find({ order: { month: 'DESC' } });
  }

  async findById(id: number) {
    return this.monthReportRepo.findOne({ where: { reportId: id } });
  }

  async findByCustomerId(customerId: number) {
    return this.monthReportRepo.find({ where: { customerId }, order: { month: 'DESC' } });
  }

  async findByStaffId(staffId: number) {
    return this.monthReportRepo.find({ where: { staffId }, order: { month: 'DESC' } });
  }

  async findByMonth(month: string) {
    return this.monthReportRepo.find({ where: { month }, order: { staffName: 'ASC' } });
  }

  async findByDepartmentName(departmentName: string) {
    return this.monthReportRepo.find({ where: { departmentName }, order: { month: 'DESC' } });
  }
}
